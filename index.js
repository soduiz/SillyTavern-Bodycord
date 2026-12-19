/**
 * index.js —— 插件入口
 *
 * 职责：
 *   1. 等酒馆就绪，挂上悬浮球
 *   2. 监听事件：AI 回复完自动推演、切聊天重新绑定
 *   3. 组装注入主 API 的内容
 *   4. 挂载扩展抽屉里的设置块
 */

import { initST, getEventSource, getEventTypes, getCtx, renderTemplate, toast, installSaveFlushHooks } from './src/st.js';
import { createGenGate } from './src/gen-gate.js';
import { settings, save, sanitizeModuleExclusivity, currentApi } from './src/settings.js';
import { ensureBaseTargets, state, commit, targetList, displayName, clearCandidateRecords, dropSnapshotsOfFloor, pruneOrphanSnapshots, syncFloorIds, resolveDeletedFloor, migrateFloorIndices, rollbackLedgerForDeletedFloor, rekeyEditedFloor, healConceiveHold, repairFetusPending, recoverEventAchievementsFromLastRaw, syncPlanSexesFromD6, repairHeritageRetry } from './src/store.js';
import { runJudge, refreshRaw, restoreCachedCandidate } from './src/judge.js';
import { forceReResolveAvatar } from './src/bodycord.js';
import { rebuildInjection, clearInjection } from './src/prompt.js';
import { initUI, refreshAll, rebuildStatusViews, refreshStatusHints, syncPresentation, openTab, closePanel, applyFabLook, refreshSettingsPaneForce, floorsOn, BUILD_LABEL } from './src/ui.js';
import { mountFloors, applyFloorPanel, lastFloorExcluded } from './src/ui-floors.js';
import { installPromptInterceptor } from './src/intercept.js';
import { installWorldInfoHooks } from './src/wi.js';
// ★ 被排除的角色卡（口径见 src/cardexclude.js 顶上那段；自动推演的入口在这里堵 ✓）
import { isCardExcluded } from './src/cardexclude.js';
import { emptyProfile, buildStatusProfile } from './src/serialize.js';
import { noteSkip } from './src/runstat.js';
import { scheduleRun, beginRun, endRun, clearPending, abortRun, isRunning } from './src/judge-queue.js';
// ★ 图鉴数据是用到才读进来的（见 src/codex.js 顶上那段）：这里负责"什么时候读"和"读完补一次"
import { ensureBuiltinCodex, onBuiltinReady, builtinReady } from './src/codex.js';

/**
 * ★ 版本串 —— 扩展面板上会显示它（`版本：1.0（构建号）`）。
 *
 * 为什么需要：**扩展管理器里那个勾选框根本不重载页面** ——
 *   页面里跑的还是"上次加载时"的旧代码，改动压根不生效 ✗。
 *   有了这个标记，一眼就能看出「跑的是不是最新的那份」：**界面上的号跟源码对不对得上**。
 *
 * ⚠️ 它直接取 `ui.js` 里拼好的那一个串（`BUILD_LABEL`）——只有一处来源，
 *   不会出现"面板号变了、这里还是旧的" ✗
 */
const BUILD = BUILD_LABEL;

let ready = false;
let judging = false;
let lastJudgeAt = 0;
const MIN_JUDGE_GAP = 1500; // 防止事件重复触发
/**
 * ★ 自动推演撞上"别人正在跑"时，最多再等一轮（A3）。
 *   为什么不能硬抢：手动推演正跑着的时候来一次自动推演，
 *   抢的话就是把玩家的请求掐掉换成自动的 —— 那正好搞反了方向 ✗
 *   （自动跑着时手动推演 ⇒ 中断自动、按手动的来 ✓）
 */
let _busyRetry = 0;

// ---------------------------------------------------------------------------

function chatKeySafe() {
    try { return getCtx()?.chatId ?? getCtx()?.charId ?? 'unknown'; }
    catch { return 'unknown'; }
}

/**
 * 「当前是谁在人机上」的指纹 = 用户角色名 + 角色卡名。
 *
 * ★ 在非聊天界面切换使用角色，名称会不同步 ✗
 *   根因：换人设时只 `syncPresentation()`（那是**头像视角**的省法），
 *        而设置页建完就锁住（`pane.dataset.ready === '1'` ⇒ 之后再进一律早退）
 *        ⇒ 里面显示的名字永远停在第一次建的那一刻 ✗
 *   ⇒ 现在按**名字真的变了没**分流：变了才重画（没变只推一遍头像/位置）✓
 *   ⚠️ 光靠事件还不准：`PERSONA_UPDATED` 也可能只是改了头像/描述（名字没变）✓
 */
function whoFingerprint() {
    try {
        const c = getCtx();
        return String(c?.name1 || '') + '\u0000' + String(c?.name2 || '');
    } catch { return ''; }
}
let _whoFp = '';

function ensurePlaceholder() {
    // 新建档的对象先给一个占位面板，免得悬浮球点开是空的
    for (const t of targetList()) {
        if (!t.profile) {
            t.profile = emptyProfile(false);
            t.raw = buildStatusProfile(displayName(t) || t.key, t.profile, t.period);
        }
    }
    commit();
}

async function doJudge(reason = '') {
    const s = settings();
    if (!s.enabled) return;
    if (judging) return;

    // ★ 2026-11-09：推演要读图鉴的数值表（周期 / 孕期 / 胎数 / 性特征…）——
    //   而图鉴现在是**用到才读进来**的 ⇒ 没就绪就先等它，绝不能拿"空图鉴"去判（会全按全局默认算）✗
    try { await ensureBuiltinCodex(); } catch { /* 读不到就照旧，失败了会记在推演结果里 */ }

    // 被「不参与推演」排除掉的楼层：**连状态都不记**。
    // 不是"记了但不显示" —— 玩家标记它就是为了让它彻底不影响数值。
    try {
        if (lastFloorExcluded()) {
            console.log('[Bodycord] 这一楼被标记为「不参与推演」，跳过', reason ? `（触发：${reason}）` : '');
            return;
        }
    } catch { /* 忽略 */ }
    const now = Date.now();
    if (now - lastJudgeAt < MIN_JUDGE_GAP) return;
    lastJudgeAt = now;

    // 借酒馆通道时不用填地址密钥，跟着酒馆当前预设走
    // ⚠️ 判据必须读**当前那条渠道**（`currentApi()`）—— 老写法读 `s.api.baseUrl / model`，
    //   而那两个字段在「插件 API 改成多套」时被 normalizeApi 永久删掉（值只存在于 list[i] 里）
    //   ⇒ 条件恒真、**自动推演一次都不跑**（手动推演照常，极难自查 ✗）
    const apiCfg = currentApi();
    if (s.api.mode !== 'st'
        && (!apiCfg || !String(apiCfg.baseUrl || '').trim() || !String(apiCfg.model || '').trim())) {
        console.warn('[Bodycord] 还没配置插件自己的 API，跳过推演');
        return;
    }

    judging = true;
    // ★ 给这次推演一个可以掐断的开关（在楼层上点「不参与推演」就能取消它）
    const signal = beginRun();
    // ★ 这次后来被别人（手动推演）抢掉了吗 —— 抢掉的话收尾时别刷新
    //   （接手那次跑完自己会刷；这里刷只会闪一下"回滚后"的旧状态 ✗）
    let superseded = false;
    try {
        const r = await runJudge({ signal });
        if (r.ok) {
            console.log('[Bodycord] 推演完成：', r.updated, reason ? `（触发：${reason}）` : '');
        } else if (r.cancelled) {
            superseded = r.superseded === true;
            // 玩家自己取消的 ⇒ 不是失败，别弹红色提示 ✓
            console.log(superseded
                ? '[Bodycord] 这次推演被后来的那次接管了（按手动的来）'
                : '[Bodycord] 这次推演被玩家取消了', reason ? `（触发：${reason}）` : '');
        } else if (r.blocked) {
            // ★ 没有系统层的时候应该禁止推演：
            //   最新那一楼不是正文（是玩家的发言 / 这次没产出正文）⇒ 不推演是**对的**，
            //   不是失败 ⇒ 不弹红提示，只记一行、并记进「自动推演跳过」✓
            console.log('[Bodycord] 最新一楼没有正文，跳过推演', reason ? `（触发：${reason}）` : '');
            try { noteSkip('没有正文'); } catch { /* 忽略 */ }
        } else {
            console.warn('[Bodycord] 推演失败：', r.error);
            // ★ 2026-11-14：报错后面补一句「可能的原因」（需求方定的：光有接口原话玩家看不懂 ✓）
            //   多显示几秒，不然一句长报错还没读完就消失了
            toast('状态推演失败：' + r.error + (r.hint ? '｜' + r.hint : ''), 'error', { timeOut: 12000 });
        }
    } catch (e) {
        console.error('[Bodycord] 推演异常', e);
    } finally {
        // ⚠️ 要带上自己那份 signal：这次要是被别人（手动推演）抢了，
        //   `_runCtrl` 已经是它那次的了，清掉就等于把它的中止开关弄丢 ✗
        endRun(signal);
        judging = false;
        try {
            if (!superseded) {
                rebuildInjection();
                refreshAll();
            }
        } catch (e) { console.warn('[Bodycord] 刷新失败', e); }
    }
}

function onChatChanged() {
    try {
        // ★ 换了聊天 ⇒ 把还在排队的那次推演清掉 ✓
        //   排队中的那次推演是**上一个聊天**的（延时已经从 8 秒拉长到 15 秒，
        //   窗口更宽了）；留着它开跑就会拿**这个**聊天的最后一楼去推 ⇒ 推错人 ✗
        try { clearPending(); } catch { /* 忽略 */ }
        // ★★ 正在跑的那次也要掐断：
        //   原来这里**只清排队**，已经发出去的请求照样会回来，而 `runJudge` 全程读
        //   `state()`（= 当前这个聊天的 chat_metadata）⇒ 旧聊天那份状态会被整份写进
        //   **新聊天**、还追加一条错快照 ✗。
        //   ⇒ 这里掐断（第一道防线），`judge.js` 里那三处换聊天守卫是第二 / 三道 ✓
        //   ⚠️ 它不算"失败"也不算"被取代"，所以 `runJudge` 会走"还原现场"那条路 ——
        //     还原的也是**旧聊天那份** beforeRun（请求期间没人改过它 ⇒ 等价于什么都没做 ✓）
        try { abortRun(); } catch { /* 忽略 */ }
        // ★ 换聊天常常连带换用户角色（酒馆的人设可以按聊天绑定）⇒ 指纹跟着重记 ✓
        _whoFp = whoFingerprint();
        // ★ 换聊天 ⇒ 楼层指纹也要重记（新聊天的楼层跟上一个聊天毫无关系）
        try { syncFloorIds(); } catch { /* 忽略 */ }
        // ★ 排队里的那次自动推演也算"上一个聊天"的（顶掉它的语义交给 scheduleRun）
        _busyRetry = 0;
        // ★ 刚打开的这个聊天里可能还躺着历史版本落盘的脚本注入
        //   （`chat_metadata.script_injects` + 内存里的 `script_inject_*`）——
        //   酒馆加载聊天时会把它重新应用上去 ⇒ 不在这儿清，界面就会看到
        //   「插件已经关了 / 被禁用着，提示词里却还有那两段」✗
        try { cleanStaleScriptInjects(); } catch { /* 忽略 */ }
        ensureBaseTargets();
        ensurePlaceholder();
        // ★ 2026-10-23：撤销 / 回滚之后那份存档可能被旧版写坏（未孕却挂着提醒 / 胎儿行）
        //   ⇒ 打开聊天时先自愈一次，再拼面板文字（不然刷新也还是那副样子 ✗）
        try { healConceiveHold(); } catch (e) { console.warn('[Bodycord] 冻结期自愈失败', e); }
        // ★ 2026-10-23：「刚着床那一轮」的尾巴（模型自己写的 d6 / 没被消费的待判标记）
        try { repairFetusPending(); } catch (e) { console.warn('[Bodycord] 刚着床残留清理失败', e); }
        // ★ 2026-10-23：手改 d6 时把性别同步回 fetusPlan（需求方：两男一女）
        try { syncPlanSexesFromD6(); } catch (e) { console.warn('[Bodycord] 同步胎性别失败', e); }
        // ★ 2026-10-23：血脉遗传特质没写进 d6 ⇒ 清掉"已发"标记，下一轮重发
        try { repairHeritageRetry(); } catch (e) { console.warn('[Bodycord] 安排重发血脉遗传失败', e); }
        // ★ 2026-10-23：从上次回包里补回被误杀的事件成就（每条回包只补一次）
        try { recoverEventAchievementsFromLastRaw(); } catch (e) { console.warn('[Bodycord] 补回事件成就失败', e); }
        refreshRaw({ force: true });
        rebuildInjection();
        // 换了聊天：切换条要重建，呈现方式也要重新判断（可能从内嵌切回悬浮窗）
        rebuildStatusViews();
        syncPresentation();
        refreshAll();
    } catch (e) {
        console.warn('[Bodycord] 切换聊天时出错', e);
    }
}

function bindEvents() {
    const es = getEventSource();
    const et = getEventTypes();

    if (!es || !et) {
        console.warn('[Bodycord] 拿不到酒馆事件系统，自动更新会失效（手动推演仍然可用）');
        return;
    }

    const on = (name, fn) => { if (et[name] && typeof es.on === 'function') es.on(et[name], fn); };

    // 左下角扩展菜单那条入口：酒馆就绪后再确认一次（容器可能被重建）
    on('APP_READY', () => { try { installWandMenuEntryWhenReady(); } catch { /* 忽略 */ } });

    // 在外面（酒馆的用户角色面板）换人设 —— 面板头像要跟着换，**名字也要跟着换** ✓
    //   （为什么要按名字分流：见上面 whoFingerprint() 那段注释 ✓）
    //   ⚠️ 读名字要**等一拍**：事件到的时候酒馆那边的 name1 可能还没换完 ✗
    const onPersonaChanged = () => {
        setTimeout(() => {
            const now = whoFingerprint();
            if (now === _whoFp) {
                try { syncPresentation(); } catch { /* 忽略 */ }
                return;
            }
            _whoFp = now;
            console.log('[Bodycord] 换了用户角色名，跟着刷新界面');
            try { forceReResolveAvatar(); } catch { /* 忽略 */ }   // 头像跟着新人设
            try { rebuildStatusViews(); } catch { /* 忽略 */ }     // 面板上的名字
            try { refreshAll(); } catch { /* 忽略 */ }
            try { refreshSettingsPaneForce(); } catch { /* 忽略 */ } // 设置页里的名字
        }, 0);
    };
    on('PERSONA_CHANGED', onPersonaChanged);
    on('PERSONA_UPDATED', onPersonaChanged);
    on('PERSONA_RENAMED', onPersonaChanged);
    on('CHAT_CHANGED', () => {
        onChatChanged();
        // 换聊天 ⇒ 设置页里那些"跟这个聊天走"的东西（已建档名单之类）也要重画 ✓
        try { refreshSettingsPaneForce(); } catch { /* 忽略 */ }
        // ★ 以前这里**无参**调 `applyFloorPanel()` ⇒
        //   `next = !!undefined = false` ⇒ 把开关打成 false + 整块摘掉，要等 ≤1.2 秒心跳才画回来 ✗
        //   ⇒ 传当前该不该开（`floorsOn()` 就是 ui.js 每次刷新用的那个判据 ✓）
        try { applyFloorPanel(floorsOn()); } catch { /* 忽略 */ }
    });

    /**
     * 生成结束后**延时**再推演。
     *
     * 默认延时必须长一点（太短的话，酒馆会出现截断或者空回的情况）；
     *   空回 / 报错这类情况不要自动生成状态栏；自动重试间隔放进设置让玩家自己填
     *   （默认 5 秒 —— 这个确实容易白白浪费 token）
     *
     * ⇒ 三件事：①延时（默认 15 秒，
     *   理由是"截断判不出来，多点时间才好赶在它开跑前把它拦下来"）
     *   ②空回/报错直接不推演 ③没跑成时按设置的重试间隔再试。
     */
    /**
     * 这一轮生成到底有没有产出消息 —— 两个信号都到了才算数（详见 src/gen-gate.js）。
     *
     * 「报错就不推演」：400 / 524 这类报错会让生成失败，**失败就不会有新消息** ✓
     *   ⇒ 不用解析状态码（插件也看不到主 API 的状态码 ✗），只看有没有新消息 ✓
     *   这一套同时覆盖：报错 ✓ 被中止 ✓ 空回 ✓
     *
     * ⚠️ 两条生成路径的先后正好相反：
     *   非流式：先「新消息」，后「生成结束」
     *   流式（真流、假流都走同一条路）：先「生成结束」，后「新消息」
     *   原来只看「新消息」这个标记有没有先到 ⇒ 流式下标记还没到，就被当成空回跳过 ✗
     *   ⇒ 现在不假设顺序：两个都记下，都到了才排；只看到「生成结束」= 报错 / 被中止 / 空回
     * ⚠️ 不覆盖"截断"（文字被掐断时里面是有字的，只有人读得出来 ✗）
     */
    const genGate = createGenGate();

    function scheduleJudge(reason) {
        const s = settings();
        // ★★ 被排除的角色卡：不排自动推演（2026-10-28）——
        //   这里是**自动推演唯一的入口**（GENERATION_ENDED / MESSAGE_RECEIVED 那几条都走它 ✓）
        if (isCardExcluded()) return;
        if (!s.autoUpdate) return;

        // 空回（最后一楼正文是空的）→ 不推演（内容都没有，推了也是白烧 token）
        // ⚠️ 这里只管"正文空不空"这一格；报错 / 被中止那一格在下面的标志法里管 ✓
        //    截断 —— 那要靠人读文意，插件判断不了 ✗
        //    ⇒ 界面文案别写"截断"（不实 ✗）
        if (s.judgeSkipEmpty !== false) {
            try {
                const chat = getCtx()?.chat || [];
                const last = [...chat].reverse().find(m => m && typeof m.mes === 'string' && !m.is_user);
                const txt = String(last?.mes ?? '').trim();
                if (!txt) {
                    console.log('[Bodycord] 最后一楼是空的，跳过自动推演');
                    try { noteSkip('最后一楼是空的'); } catch { /* 忽略 */ }
                    return;
                }
            } catch { /* 读不到就照常推演 */ }
        }

        // ★ 重试间隔和生成结束后的自动推演延时都改成**秒**
        //   （毫秒用着很麻烦）⇒ 设置里存的是秒，这里乘回毫秒 ✓
        //   ⚠️ 别写成 `Number(x) || 15` —— 填 0（不等待）是**合法值**，`||` 会把它变成 15 ✗
        const _delaySec = Number(s.judgeDelaySec);
        const delay = Math.max(0, Number.isFinite(_delaySec) ? _delaySec : 15) * 1000;
        // ⚠️ 这里原来还有一道 `if (isStBusy()) 再过一会儿重试` ——
        //   那是给「借用酒馆通道」防递归用的。通道删掉之后 `_stBusy` 永远是 false，
        //   整段是死代码（而且"推演会触发 GENERATION_ENDED"这个前提也不存在了），
        //   所以一起删了。要重新支持"借酒馆通道"的话，得连这套标记一起恢复。
        // ★ 排队交给 judge-queue 管（新的会顶掉旧的，而且玩家能从楼层上取消它）✓
        scheduleRun(() => {
            // ★★ 已经有一次在跑（多半是刚点的手动推演）⇒ **让位，不抢**（A3）✓
            //   抢的话就是把玩家的请求掐掉换成自动的 —— 方向正好反了 ✗
            //   （自动跑着时手动推演 ⇒ 中断自动、按手动的来 ✓）
            if (isRunning()) {
                if (_busyRetry < 1) {
                    _busyRetry++;
                    console.log('[Bodycord] 已经有一次推演在跑了，这次自动推演再等一轮');
                    scheduleJudge(reason);
                    return;
                }
                console.log('[Bodycord] 已经有一次推演在跑，这次自动推演跳过');
                try { noteSkip('另一次推演还在跑'); } catch { /* 忽略 */ }
                return;
            }
            _busyRetry = 0;
            doJudge(reason);
        }, delay);
    }

    on('GENERATION_ENDED', () => {
        genGate.onEnded();

        // ★ 玩家把「空回跳过」关了 ⇒ 老口径：结束就排，不看有没有新消息 ✓
        if (settings().judgeSkipEmpty === false) {
            if (genGate.claimEndedOnly()) scheduleJudge('GENERATION_ENDED');
            return;
        }

        // ★★ 两个信号都到了 ⇒ 排（非流式是这条：新消息先到）✓
        if (genGate.claim()) {
            scheduleJudge('GENERATION_ENDED');
            return;
        }

        // ★ 只看到「生成结束」、没看到「新消息」⇒ 报错 / 被中止 / 空回，不推演
        // ⚠️ 这里**不能立刻定原因**：酒馆是先发 ENDED、后发 STOPPED
        //   （stopGeneration 里 hideStopButton 先跑 ⇒「被中止」的信号晚一步到 ✗）
        //   ⇒ 等一拍（同一轮事件循环结束）再记，那时两种信号都齐了 ✓
        // ⚠️ 流式下「新消息」就在后面几行：它会先把这次排上，这里等一拍后看到
        //   已经有消息了就什么都不做（靠序号认出自己是不是过期的那一轮 ✓）
        const my = genGate.serial();
        setTimeout(() => {
            if (my !== genGate.serial()) return;
            if (genGate.got()) return;
            const why = genGate.aborted() ? '被中止' : '没有产出内容';
            console.log(`[Bodycord] 这次生成${why}，跳过自动推演`);
            try { noteSkip(why); } catch { /* 忽略 */ }
        }, 0);
    });

    // ★ 玩家按了停止（也可能被别的扩展中止）—— 记下来，好和"报错"分开 ✓
    on('GENERATION_STOPPED', () => { genGate.onStopped(); });

    on('MESSAGE_RECEIVED', () => {
        // ★ 真的有消息进来了 ⇒ 这次生成是成功的 ✓（报错的路径不会走到这里）
        genGate.onMessage();
        // 多了一楼 ⇒ 楼层指纹跟着记一份（删楼时靠它反推被删的是哪一楼 ✓）
        try { syncFloorIds(); } catch { /* 忽略 */ }
        // ★ 多了一楼 ⇒ 标题栏那颗「这一楼待推演」要立刻亮起来。
        //   手动推演档下 `scheduleJudge()` 第一句就 return、全程不会 `refreshAll()`
        //   ⇒ 原来这颗胶囊会一直停在上一次推演完的样子（隐藏着）✗
        try { refreshStatusHints(); } catch { /* 忽略 */ }
        // ★ 有些版本没有 GENERATION_ENDED ⇒ 新消息就是这轮的结束信号
        if (!getEventTypes().GENERATION_ENDED) genGate.onEnded();
        // ★★ 结束信号先到的（流式就是这条）⇒ 这里把这次排上 ✓
        if (genGate.claim()) scheduleJudge('MESSAGE_RECEIVED');
    });

    on('MESSAGE_SWIPED', (mesId) => {
        // ★ 只认**最后一楼**：
        //   旧的某一楼切候选（备选回复）时**不重算、不动数据** ✓ —— 真要重算就得从那一楼往后
        //   全部重来，代价太大；所以那边只在楼层面板上写清"显示的是当初推演时的那个候选" ✓
        //   （⚠️ 这跟"重新生成"不是一回事：重新生成是酒馆先把那一楼删掉再生成新的 ⇒
        //     同一楼、内容换了 ⇒ 走回滚重算 ✓；别把这两件事混起来 ✗）
        try {
            const chat = getCtx()?.chat || [];
            if (Number(mesId) !== chat.length - 1) {
                console.log('[Bodycord] 切的是旧楼层的候选回复，按约定不重算（面板会写明它显示的是当初那个候选）');
                return;
            }
        } catch { /* 读不到就照旧 */ }

        // 候选换了 ⇒ 楼层指纹跟着更新（删楼时靠它反推真下标 ✓）
        try { syncFloorIds(); } catch { /* 忽略 */ }

        // ★★ 这一条候选**算过** ⇒ 直接读它自己的记录（零调用、不烧 token）✓
        //   这几条候选的记录都应该存着，而不是每次都重新生成 ✓
        try {
            const r = restoreCachedCandidate();
            if (r.ok) {
                console.log('[Bodycord] 切到一条算过的候选，直接读记录（楼层 ' + r.floor + '）');
                try { refreshAll(); } catch { /* 忽略 */ }
                return;
            }
        } catch { /* 没记录就往下走 */ }

        // 没有记录：老版本留下的候选，或者刚生成还没算过 ⇒ 按设置决定要不要补算一次
        if (settings().updateOnSwipe) scheduleJudge('MESSAGE_SWIPED');
    });

    // ★★ 「消息被删除」—— 重新生成会**先删掉那一楼**再生成新的
    //   （script.js 的 Generate：`chat.length = chat.length - 1` ＋ MESSAGE_DELETED），
    //   所以那一楼的旧候选记录**直接作废、删掉** ✓
    //   重新生成的话旧记录可以删掉，因为 ROLL 走的东西回不来了；
    //     但备选回复不一样 ✓✓ —— 而备选回复（swipe）**不发这个事件** ⇒ 记录留着 ✓
    //
    //   ★★ 但酒馆给的**不是"被删掉的那一楼"**（script.js 里四个发事件的地方给的都是
    //     **删完之后**的 `chat.length` ✗）—— 删最后一楼时刚好相等，删中间那一楼就不等了。
    //     ⇒ 用楼层指纹反推真下标（`resolveDeletedFloor`），再把按楼层存的东西整体往前挪
    //       （`migrateFloorIndices`）✓ 详见 store.js 顶部那段说明
    on('MESSAGE_DELETED', (reported) => {
        try {
            const idx = resolveDeletedFloor(reported);
            if (idx < 0) { console.warn('[Bodycord] 认不出被删的是哪一楼，这次不动按楼层存的东西'); return; }
            // ★ 被删的是最新一层推演 ⇒ 先把账本退回这一楼之前（注入 / 面板 / 下一次推演都用这一份）
            const rb = rollbackLedgerForDeletedFloor(idx);
            const n = clearCandidateRecords(idx);
            const sn = dropSnapshotsOfFloor(idx);
            const moved = migrateFloorIndices(idx);
            // ★ 兜底：按指纹再审一遍（事件认错楼层 / 落盘被守卫挡住时也能清掉幽灵快照 ✓）
            try { pruneOrphanSnapshots(); } catch { /* 忽略 */ }
            const bits = [];
            if (rb.did) bits.push('账本退回这一楼之前');
            if (n) bits.push('作废候选记录 ' + n + ' 条');
            if (sn) bits.push('删掉这一楼的时光机快照 ' + sn + ' 条');
            if (moved.excluded) bits.push('挪「不参与推演」标记 ' + moved.excluded + ' 处');
            if (moved.floors) bits.push('挪候选楼层 ' + moved.floors + ' 个');
            if (moved.snapshots) bits.push('挪快照楼层号 ' + moved.snapshots + ' 条');
            console.log(`[Bodycord] 第 ${idx} 楼被删了（酒馆给的数是 ${reported}）` + (bits.length ? '：' + bits.join('、') : ''));
            // ★ 账本 / 记录变了 ⇒ 注入与面板都要当场换到这一份（只重算提示、下一次重新生成时 GENERATION_STARTED 已经先跑过一轮旧的）
            try { rebuildInjection(); } catch (e) { console.warn('[Bodycord] 删楼后重建注入失败', e); }
            try { refreshAll(); } catch (e) { console.warn('[Bodycord] 删楼后刷新面板失败', e); }
        } catch (e) { console.warn('[Bodycord] 处理「消息被删除」出错', e); }
        // ★ 少了一楼 ⇒ 「这一楼待推演」可能不用亮了（或刚亮的该灭）⇒ 当场重算一次 ✓
        try { refreshStatusHints(); } catch { /* 忽略 */ }
    });

    // 改了正文 ⇒ 楼层指纹跟着更新（不然下次删楼会认错是哪一楼 ✗）
    //   ★ 2026-10-23 需求方报过修改正文之后记录会丢失：候选记录与时光机快照都按正文指纹认哪一条，
    //     正文一改指纹就变 ⇒ 记录对不上，楼层面板说"本楼暂无推演记录"，下次清理还会当孤儿删掉 ✗
    //     ⇒ 先把这一楼的记录换到新指纹上，再同步楼层号 ✓
    //   ⚠️ 不在这里再挂一个 MESSAGE_SWIPED —— 上面已经有一个了（重复挂虽然不炸，但没必要）
    const syncFloors = () => { try { syncFloorIds(); } catch { /* 忽略 */ } };
    const onEdited = (reported) => {
        try {
            const idx = Number(reported);
            if (Number.isFinite(idx) && idx >= 0) {
                const n = rekeyEditedFloor(idx);
                if (n) console.log(`[Bodycord] 第 ${idx} 楼正文改过：把 ${n} 条记录换到新指纹上`);
            }
        } catch (e) { console.warn('[Bodycord] 处理「消息被编辑」出错', e); }
        syncFloors();
    };
    on('MESSAGE_EDITED', onEdited);
    on('MESSAGE_UPDATED', onEdited);

    on('GENERATION_STARTED', () => {
        // ★ 新一次生成开始 ⇒ 门控清干净（这一轮的两个信号都还没到）✓
        genGate.reset();
        // 生成前确保注入是最新的
        try { rebuildInjection(); } catch { /* 忽略 */ }
    });

    // 楼层小面板：把「楼层与推演追踪」那排折叠面板挂进聊天楼之间（开关在设置里那个「楼层显示」✓）
    try { mountFloors(getCtx()); } catch { /* 忽略 */ }
    // ★ 启动时也传当前该不该开（无参 = false ⇒ 白摘一次 ✗）
    try { applyFloorPanel(floorsOn()); } catch { /* 忽略 */ }
}

// ---------------------------------------------------------------------------
// 左下角「魔法棒」菜单入口
//
// 2026-10-31 报「手机版本没有悬浮球」，要一个左下角扩展菜单的入口。
// 那个菜单就是酒馆的 wand 菜单（容器 `#extensionsMenu`，别的插件也是往这里加一条）。
// ⚠️ 容器是酒馆在启动时现渲染出来的（wandMenu 模板），可能比我们晚 ⇒ 没拿到就重试几次 ✓
// ---------------------------------------------------------------------------

const WAND_ENTRY_ID = 'bc-wand-entry';
/** 我们自己那一格（跟酒馆内置扩展一样包一层 `*_wand_container` ✓） */
const WAND_BOX_ID = 'bodycord_wand_container';

/** 点魔法棒里那一条 ⇒ 打开面板（再点一次 = 关上）✓ */
function onWandEntryClick() {
    try {
        // 跟点悬浮球一个效果：开着就关、关着就开（这样手机上没有球时也能关掉面板 ✓）
        if (document.querySelector('.bc-root.show')) { closePanel(); return; }
        openTab(settings().ui.openTab || 'status');
    } catch (e) { console.warn('[Bodycord] 从扩展菜单打开面板失败', e); }
}

/**
 * 在左下角扩展菜单（魔法棒）里加一条「Bodycord 生理孕育面板」。
 * @returns {boolean} 已经挂上（或本来就有）返回 true
 */
function installWandMenuEntry() {
    try {
        const menu = document.querySelector('#extensionsMenu');
        if (!menu) return false;
        const existing = document.getElementById(WAND_ENTRY_ID);
        if (existing && menu.contains(existing)) return true;
        existing?.remove();

        let box = document.getElementById(WAND_BOX_ID);
        if (!box || !menu.contains(box)) {
            box?.remove();
            box = document.createElement('div');
            box.id = WAND_BOX_ID;
            box.className = 'extension_container';
            menu.appendChild(box);
        }

        // 写法照酒馆内置扩展（翻译 / 图库那几条）抄的：同样的类名 ⇒ 各家主题下样子一致 ✓
        const item = document.createElement('div');
        item.id = WAND_ENTRY_ID;
        item.className = 'list-group-item flex-container flexGap5 interactable';
        item.tabIndex = 0;
        item.title = '打开 / 关闭 Bodycord 面板';
        item.innerHTML = '<div class="fa-fw fa-solid fa-heart-pulse extensionsMenuExtensionButton"></div><span>Bodycord 生理孕育面板</span>';
        item.addEventListener('click', onWandEntryClick);
        item.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onWandEntryClick(); }
        });
        box.appendChild(item);

        // 酒馆只在"菜单里有东西"时才露出魔法棒按钮（showHideExtensionsMenu）——
        //   别的扩展都没挂时，我们这一条也要能把按钮叫出来 ✓
        try {
            const btn = document.getElementById('extensionsMenuButton');
            if (btn && getComputedStyle(btn).display === 'none') btn.style.display = 'flex';
        } catch { /* 忽略 */ }
        return true;
    } catch (e) {
        console.warn('[Bodycord] 挂扩展菜单入口失败', e);
        return false;
    }
}

let _wandObserver = null;
/**
 * 菜单容器可能比我们晚渲染、也可能被宿主重建（Luker / TT / 主题脚本）⇒
 *   ① 先每 250ms 试一次，最多 10 秒；
 *   ② 之后挂一个 MutationObserver：菜单出现 / 被重建、我们那一条被摘掉 ⇒ 立刻补回去 ✓
 */
function installWandMenuEntryWhenReady() {
    installWandMenuEntry();
    let tries = 0;
    const timer = setInterval(() => {
        if (installWandMenuEntry() || ++tries >= 40) clearInterval(timer);
    }, 250);
    if (_wandObserver || typeof MutationObserver !== 'function') return;
    let pending = false;
    _wandObserver = new MutationObserver(() => {
        if (pending) return;
        pending = true;
        // 合并同一帧里的多次变动，别每个节点都跑一遍 ✓
        setTimeout(() => {
            pending = false;
            if (!document.getElementById(WAND_ENTRY_ID)?.isConnected) installWandMenuEntry();
        }, 50);
    });
    try { _wandObserver.observe(document.body, { childList: true, subtree: false }); } catch { /* 忽略 */ }
    try {
        const menu = document.querySelector('#extensionsMenu');
        if (menu) _wandObserver.observe(menu, { childList: true, subtree: true });
    } catch { /* 忽略 */ }
}

// ---------------------------------------------------------------------------
// 扩展抽屉里的设置块
// ---------------------------------------------------------------------------
async function mountDrawer() {
    // 已经挂过就不再挂第二份（重载插件 / 重复调用时会出现两个抽屉 ✗）
    if (document.querySelector('.bodycord-drawer')) return;

    let html = '';
    try {
        html = await renderTemplate('settings.html');
    } catch (e) {
        console.warn('[Bodycord] settings.html 加载失败', e);
    }
    if (!html || !html.trim()) {
        // ★ 2026-11-08：模板没读到时**照样给一个能用的抽屉**。
        //   以前读不到就拿着空字符串挂上去 ⇒ 扩展设置里是一个点不开的空壳，
        //   玩家只会看到「设置打不开」，控制台里的那条警告没人会看 ✓
        console.warn('[Bodycord] settings.html 没读到，改用内置的最小抽屉');
        html = '<div class="bodycord-drawer-inner"><div class="inline-drawer">'
            + '<div class="inline-drawer-toggle inline-drawer-header"><b>生理孕育状态面板</b>'
            + '<div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>'
            + '<div class="inline-drawer-content">'
            + '<div class="bodycord-drawer-row"><input type="button" class="menu_button" id="bc-drawer-openpanel" value="打开面板"></div>'
            + '<div class="bodycord-drawer-row"><label class="checkbox_label" for="bc-drawer-enabled">'
            + '<input type="checkbox" id="bc-drawer-enabled"><span>启用插件</span></label></div>'
            + '</div></div></div>';
    }

    // ★ 2026-11-08：宿主要等酒馆把「扩展设置」那一栏画出来。
    //   以前只查一次、查不到就静默返回 ⇒ 宿主的 DOM 晚一点 / 版本不同时就**没有设置抽屉**，
    //   玩家表现成「设置打不开 / 跳不出来」，而插件别的功能都正常 ✓
    //   ⇒ 最多等 20 秒，每 0.5 秒查一次
    let host = null;
    for (let i = 0; i < 40; i++) {
        host = document.querySelector('#extensions_settings2') || document.querySelector('#extensions_settings');
        if (host) break;
        await new Promise((res) => setTimeout(res, 500));
    }
    if (!host) {
        console.warn('[Bodycord] 找不到扩展设置区（#extensions_settings2 / #extensions_settings），设置抽屉没挂上');
        return;
    }

    const wrap = document.createElement('div');
    wrap.className = 'bodycord-drawer';
    wrap.innerHTML = html;
    host.appendChild(wrap);

    // ⚠️ 这里原来还有 5 段 `wrap.querySelector('#bc-drawer-…')` ——「打开面板 / 设置 /
    //   手动推演 / 自动更新 / 注入主 API」那五颗控件。但 `settings.html` 里**从来没有过**
    //   这五个元素（它只渲染「启用插件」这一格）⇒ 那 5 段永远落空、静默跳过，
    //   是死代码。
    //   ⇒ 删掉，不再假装这里能配（那几个开关的真实入口：抽屉下面那颗「启用插件」、
    //     设置页里的推演与追踪、悬浮球菜单 / 面板本身）✓
    //   ⚠️ 以后要往这里加控件，先把 `<input id="bc-drawer-…">` 写进 settings.html ✗

    // 版本徽章：一眼看出当前跑的是哪一版
    try {
        const host2 = wrap.querySelector('.inline-drawer-content') || wrap;
        {
            const v = document.createElement('div');
            v.style.cssText = 'margin-top:6px;opacity:.6;font-size:11px';
            v.textContent = '版本：' + BUILD;
            host2.appendChild(v);
        }
    } catch { /* 忽略 */ }

    const enableBox = wrap.querySelector('#bc-drawer-enabled');
    if (enableBox) {
        enableBox.checked = !!settings().enabled;
        enableBox.addEventListener('change', () => {
            settings().enabled = enableBox.checked;
            save();
            if (settings().enabled) rebuildInjection();
            else clearInjection();
        });
    }

    // ★ 抽屉里的「打开面板」：手机上找不到悬浮球时的进面板入口
    //   （2026-10-31 报「手机版本没有悬浮球」⇒ 在这里给一颗按钮，位置就在酒馆左边的「扩展」里 ✓）
    const openBtn = wrap.querySelector('#bc-drawer-openpanel');
    if (openBtn) {
        openBtn.addEventListener('click', () => {
            try { openTab(settings().ui.openTab || 'status'); }
            catch (e) { console.warn('[Bodycord] 从抽屉打开面板失败', e); }
        });
    }
}

// ---------------------------------------------------------------------------
// 启动
// ---------------------------------------------------------------------------

async function boot() {
    if (ready) return;
    ready = true;

    await initST();

// 发送前瘦身：只让主 API 看到最近几条状态栏（老的状态栏信息完全重复，白吃 token）
try {
    const r = installPromptInterceptor();
    if (!r.ok) console.warn('[Bodycord] 状态栏瘦身没挂上：' + (r.error || '未知原因'));
} catch (e) { console.warn('[Bodycord] 挂拦截器失败', e); }

// 给推演读世界书：挂上世界书的两个事件（扫之前给条目、扫之后给"这一轮真注入的那批" ✓）
try {
    const r = installWorldInfoHooks();
    if (!r.ok) console.warn('[Bodycord] 世界书监听没挂上：' + (r.error || '未知原因'));
} catch (e) { console.warn('[Bodycord] 挂世界书监听失败', e); }

// ★ 收尾落盘：
//   酒馆的落盘有 1 秒防抖 ⇒ 改完 1 秒内刷新 / 关页面，最后那一下可能没写进文件 ✗
//   ⇒ 页面被藏起来（切标签 / 最小化 / 关）时用非防抖入口立刻补一次 ✓（只对聊天数据有效）
try {
    if (!installSaveFlushHooks()) console.warn('[Bodycord] 收尾落盘钩子没挂上（拿不到 window？）');
} catch (e) { console.warn('[Bodycord] 挂收尾落盘失败', e); }

    // 把设置缓存清掉，确保读的是酒馆里的最新值
    try { settings(); } catch (e) { console.warn('[Bodycord] 读取设置失败', e); }

    // 清理模块互斥冲突（老存档可能留着「现实向 + 二次元向」两个都开的状态）
    try {
        const off = sanitizeModuleExclusivity();
        if (off.length) toast(`已自动关掉冲突的模块：${off.join('、')}（同类变体只能开一个）`);
    } catch { /* 忽略 */ }

    initUI();
    applyFabLook();

    // 兜底：酒馆的 disable 钩子万一没被调到（本地扩展命名 / 版本差异），
    // 自己盯着"我是不是被禁用了" —— 只要 JS 还活着就一定能清掉注入。
    try { startDisabledWatch(); } catch (e) { console.warn('[Bodycord] 禁用监视器没起来', e); }

    // 清掉历史版本走「/inject 退路」时落进聊天文件的那两条注入 ——
    // 不清的话，酒馆每次加载聊天都会把它们重新应用上去（禁用插件也去不掉）。
    try { cleanStaleScriptInjects(); } catch (e) { console.warn('[Bodycord] 清历史注入失败', e); }

    onChatChanged();
    bindEvents();
    installWandMenuEntryWhenReady();
    mountDrawer().catch(e => console.warn('[Bodycord] 抽屉挂载失败', e));

    // ★★ 图鉴数据（757KB）**等页面画完再读** ——
    //   插件自己的启动（悬浮球 / 面板 / 注入）先跑完，别让它跟酒馆抢首屏的 CPU ✓
    //   读完之后补一次注入和界面：读之前那一轮如果正好在发提示词，
    //   `prompt.js` 会**整段跳过种族设定**（不拿空图鉴骗模型），这里负责把它补上 ✓
    onBuiltinReady(() => {
        console.log('[Bodycord] 图鉴数据读进来了');
        try { rebuildInjection(); } catch { /* 忽略 */ }
        try { refreshAll(); } catch { /* 忽略 */ }
        try { refreshSettingsPaneForce(); } catch { /* 忽略 */ }
    });
    {
        const kick = () => { ensureBuiltinCodex().catch(() => { /* 日志在 codex.js 里 */ }); };
        try {
            if (typeof window.requestIdleCallback === 'function') {
                window.requestIdleCallback(kick, { timeout: 2000 });
            } else {
                setTimeout(kick, 1200);
            }
        } catch { setTimeout(kick, 1200); }
    }

    console.log('[Bodycord] 已加载。聊天：', chatKeySafe());
}

/** 等酒馆上下文可用再启动
 *  ⚠️ 原来只等 15 秒（60 × 250ms）——手机 / 云酒馆冷启动慢的时候会直接放弃，悬浮球永远不出现 ✗
 *  ⇒ 放宽到 2 分钟（只是一个便宜的轮询，拿到就停 ✓） */
function waitForST(tries = 480) {
    if (window.SillyTavern && typeof window.SillyTavern.getContext === 'function') {
        boot();
        return;
    }
    if (tries <= 0) {
        console.warn('[Bodycord] 等不到 SillyTavern.getContext()，插件不会启动');
        return;
    }
    setTimeout(() => waitForST(tries - 1), 250);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => waitForST(), { once: true });
} else {
    waitForST();
}

// ---------------------------------------------------------------------------
// 扩展钩子（manifest.json 里声明 hooks.disable / hooks.enable）
//
// ⚠️ 为什么要 onDisable：酒馆的扩展开关**不重载页面**
//   （扩展管理器里点开关走 disableExtension(name, false)），
//   于是插件被禁用后 JS 还在跑、注入还留在提示词里 ——
//   症状（插件在管理扩展程序关闭之后提示词还在插入）就是这个。
//   逻辑放在 src/lifecycle.js（那里能单独测），这里只负责转出去。
// ---------------------------------------------------------------------------

// ⚠️ 只转 onDisable —— 绝对不能加 onEnable，原因见 src/lifecycle.js 里的注释
export { onDisable } from './src/lifecycle.js';
import { startDisabledWatch } from './src/lifecycle.js';
import { cleanStaleScriptInjects } from './src/compat.js';

// 提供给控制台调试用
window.__bodycord = {
    settings, save, state, runJudge, rebuildInjection, clearInjection, openTab,
    version: BUILD_LABEL,
};
