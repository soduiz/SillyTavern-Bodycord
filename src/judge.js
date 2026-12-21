/**
 * judge.js —— 插件自己的「状态推演」调用
 *
 * 这是整个插件的核心。主 API 完全不知道判定规则的存在，
 * 所有算数值的活都在这儿干，产出结构化 JSON，再交给面板显示。
 */

import { MODULES } from './modules.js';
import {
    settings, isModuleOn, moduleText, moduleTextRaw, moduleRole, moduleScope, save, zonesFeatureOn,
    isCycleDependent, patchSendGroups, patchGroupSuffix, patchBlockTitle,
    isNeutralMode, isGateEnabled, wiHeritageAuto, wiHeritageSources, wiBindOn,
    achOn, achLenOf, buildAchText, currentApi, bodyCycleParamsOf, ovuModeOf, spanCapDaysOf, fetusCountOf,
    isNoCycleMode,
    postpartumDefaultRange,
    fetusOvumRangeOf, fetusMixRangeOf, fetusSexRangeOf, fetusDevAllLines, judgeBasisOf,
    windowLastDayOf, eggLifeRangeOf, termNameOf,
} from './settings.js';
import { chatCompletion, extractJson } from './api.js';
// ★ 2026-11-14：失败时那句话的「可能的原因」单独一个文件（纯文案，判据只认错误串与回包原文 ✓）
import { failureHint } from './judge-hint.js';
// ★ 2026-11-06（第三批）：判定读图鉴 —— 孕期 / 胎数 / 性别 / 同卵 / 混合 / 单位都从条目里取
//   ⚠️ 读不出来时这里返回 null，调用方退回原来的规则正文（老行为一字不变 ✓）
import {
    readPregDaysOf, readCountOf, readOvumOf, readMixOf, readSexRangesOf, readUnitOf, codexEntryOf,
    readDevStagesOf, readShowWeekOf, shadowLog, parseGestDaysText,
    readEggSpansOf, mixedRacePoolOf, codexValueOf, readMilkOf,
    needsLifeTier, applyLifeTierReport,
} from './codex-values.js';
// ★ 2026-11-08：图鉴里没有这一族 ⇒ 在这个聊天里记一条临时映射（只借名字，数值借最像的）
import { getChat, getChatKey, getCtx } from './st.js';
import {
    trackingRoster, targetList, displayName, userDisplayName,
    upsertTargetResult, commit, state, pushSnapshot, applyTraceReport, tracesForPrompt, recordInsemination,
    applySexEventLog, guardKeyOf,
    pregWeeksOf,
    settleCycle, effectiveFertilityForPrompt, fertilityThroughDay,
    amenorrheaLedgerOf, setAmenorrheaMark,
    syncPregnancyState,
    recordEmergencyPill, listPills,
    setOvuJudgment, patchOvuJudgment, setImpregnatorLocks, judgmentForPrompt, implantEggForPrompt, patchRow1ForEgg, setLastJudgeReport, setLastJudgeRaw,
    currentDate, dateMode, setCurrentDate, advanceDate, FICTION_DATE_START, activeCalendarNow,
    cycleDayNum, timeUnitNow, setCurrentTime, storyDateTimeNow,
    refreshDueDates,
    cycleDayNow, cycleStartDateOf, setCycleDayOf, ensureCycleState,
    beginCycleAfterSettle, drawCycleLenNowOf,
    postpartumOf, postpartumMarkerOf, startPostpartumFor, clearPostpartumFor, handOverPostpartum, inPostpartumOf, conceiveDuringPostpartum,
    setCheckpoint, checkpointInfo, restoreCheckpoint, rememberRollbackPoint, hashText, manualEditSeq, syncLastFloorSnapshot,
    captureManualOverlay, restoreManualOverlay,
    getFloorCandidate, setFloorCandidate, restoreCandidate, bodyLockOf, periodModeOf, traceOnOf, getOvuJudgment,
    captureStateData, restoreStateData, addAchievements, collectReportedAchievements, addChildren, getImpregnatorLocks, isExcluded,
    USER_KEY,
    applyHeritageNow,
    inseminationElapsedForPrompt,
    inseminationGainOf,
    recentRiskForPrompt,
    panelProfileForText,
    awarenessStateOf, awarenessReferenceForPrompt, awarenessTextOf,
    repairStaleSnapshotD5,
    syncEggStates,
    birthKidsSnapshotOf,
    activeClutchesOf,
    hatchClutchesNow,
    fetusPlanOf,
    fetusGrowthStageForPrompt,
    adoptFetusFromD6,
    renderFetusHeadOf,
    writeFetusOf,
    setFetusPlanOf,
    isTargetLoose,
    makeFetusPlan,
    collapseLocksForSameOvum,
    applyFetusPlanOf,
    isProfileFieldFixed,
    fertilityRateTextOf,
    impregnatorTextOf,
    quietCalcTextOf,
    fixCalcLeadPhase,
    fixCycleTermText,
    spermLoadTiersForPrompt,
    lactationRefForPrompt,
    postpartumRecoveryForPrompt,
    needsRaceCaps,
    applyNewFacesReport,
    needsImpregnatorXeno,
    needsTraceConstitution,
    decayTracesForTarget,
    markConceivedInsems,
    timeJumpSkipsBody,
    timeJumpSkipsBodyManual,
    shiftRecordedDatesBy,
    canShiftRecordedDatesBy,
    bodySkipsFor,
    setTagAskPending,
    identOf,
    findTargetByReportedName,
    pendingSpermForPrompt,
    recentInsemForPrompt,
    pregnancyStateForPrompt,
    pregElapsedOf,
    implantDateOf,
    diapauseWaitOf,
    spermLoadTierOf,
    spermTierFromText,
    bumpSpermLoad,
    decaySpermLoad,
    spermBellyLine,
    syncDueAlerts,
    listAlerts,
    upsertAlert,
    zonesStimSummary,
    refreshCycleFieldsOf,
    vitalsForPrompt,
    rollTalentFor,
    rollDominantSrcFor,
    unifySameOvumTraits,
    applyTalentStrength,
    fetusBriefText,
    expandBirthKids,
    maybeInduceOvu,
    periodPrefsOf,
} from './store.js';
import { parseFetus, buildFetus } from './fetus.js';
import { acquirePool, poolPrompt, recordUsage, getLastUsage, fillUsageValues, currentPool } from './dice.js';
import { isSuperseded } from './judge-queue.js';
import { buildStatusProfile, buildUntrackedProfile, emptyProfile } from './serialize.js';
import { moduleActive, isPregnant, isMenstruating, canBePregnantPerson, canImpregnatePerson, canBearXenoPerson, isXeno, conceptionRate, heritageDue } from './prompt.js';
import { prepareWorldInfoForJudge } from './wi.js';
// ★ 2026-11-06（第七批）：角色绑定的世界书条目（「设定来源」）——
//   正常轮按在场对象带；遗传判定那一轮先带两边绑的，都没绑才临时带整本 ✓
import { boundsOfTargets, heritageBoundsOf, heritageBoundsOfMany, cardDescsOfTargets } from './wi-bind.js';
import { isFieldOn, periodDaysOf } from './settings.js';
import { specFor, readZoneRows, applyFertilityTierReport, needsFertilityTier, applySpermPowerTierReport, needsSpermPowerTier, recentSexKeep, applyAwarenessTierReport, applyAwarenessEventReport, needsAwarenessTier } from './params.js';
import { runFertilizationJudgment, lockImpregnatorsPerChild, rollSpermLife, rollGestationDays, rollImplantJudge } from './judgment.js';
import { diffDays, formatFictionDate, parseClock, addDays, parseFictionDate } from './fiction-date.js';

// ---------------------------------------------------------------------------
// 换聊天守卫
// ---------------------------------------------------------------------------

/**
 * ⚠️⚠️ 推演是**异步**的（要等模型几秒到几十秒），而 `state()` 每次都去读
 *   **"当前这个聊天"** 的 chat_metadata ⇒ 中途换了聊天，这一次推演的结果就会
 *   写进**另一个聊天**（整份状态被覆盖 + 追加一条错快照）✗。
 *
 * 原来的防护只有一个 `onChatChanged` 里的 `clearPending()` ——
 *   那只清"还在排队、还没发出去"的那次，**已经发出去的请求照样会回来** ✗。
 *
 * ⇒ 判据：开跑时记一份"这一次是给哪个聊天算的"（`getChatKey()`），
 *   凡是**要落盘/改状态**的地方先比一次；一变就直接放弃，一个字都不写 ✓。
 *   这是**第二道**防线（第一道在 index.js 的 onChatChanged：换聊天就把这次请求掐断 ✓）。
 */
function chatKeyNow() {
    try { return getChatKey(); } catch { return ''; }
}

// ★ 受精判定那一轮就把「胎位」掷满
//   子1 到子4，每一胎各自从候选池里独立掷一次（真骰子，骰子页签上看得到）。
//   为什么不在胎数判出来之后再补掷：受精成功却**着床失败**时，补掷永远不会发生
//   ⇒ 骰子页签上缺一半、看起来很怪 ✗（要的是一次掷完）
//   ⚠️ 5 胎以上归模块里的「分批归属」（几十上百枚不可能逐枚掷）
const IMPREGNATOR_SLOTS = 4;

// ---------------------------------------------------------------------------
// 输出契约（写给模型看的）
// ---------------------------------------------------------------------------

// ⚠️ 契约是**真发给 AI 的文本**（buildContract() 只删可选字段行，不剥注释）⇒ 模板字符串里：
//   · 不许出现「插件」二字（要指代执行方就用「系统」）
//   · 不许 markdown 加粗（`**`）
//   · 不许描述性破折号（`——`）
//   · 不许留 `//` 注释（模型会照着写）
//   这四条同样适用于契约模板（自测脚本 有断言盯着 ✓）
//   ⚠️ 想写"为什么这么改"这种给开发者看的话，就写在这行注释里，**别写进模板** ✗
//   ★ `Is_Pregnant` 那一格不在契约里 —— 它由插件自己掌握
//     （起点 = 着床完成日到点，见 store.js 的 `syncPregnancyState`；终点 = 分娩 / 妊娠终止事件）。
//     AI 只在【上一轮状态】的 vars 里读它 ⇒ **别再往契约里加回来** ✗
const CONTRACT_TEMPLATE = `你必须只输出一个 JSON 对象，结构如下（不要输出任何 JSON 以外的文字，不要用 markdown 代码块）：

{
  "rollsUsed": [
    { "for": "这个随机数是给哪个判定用的", "ref": "从池里取的编号，例如 R1 / S1" }
  ],
  "newFaces": [
    {
      "name": "本轮剧情里出现过、又不在「追踪对象名单」里的名字。照剧情里的写法写，不要加括号说明@@NEWFACE_TRACK_NOTE@@",
      "race": "这个人的种族。优先看世界书设定 / 角色描述 / 名单里写的设定，那里写明了就以它为准；没写明再按剧情线索判。判不出来就留空，不要编",
      "race_source": "上面那个种族是怎么来的，只填这三个词之一：设定（世界书 / 角色描述 / 名单设定里明写了真相）／推断（设定没写，从剧情或角色卡推的）／存疑（材料里确实没写、也推不出来）"
    }
  ],
@@ACHIEVEMENTS_FIELD@@
@@BODY_EXPERIENCED@@
  "targets": [
    {
      "name": "对象名字。玩家本人一律写 {{user}}；别的对象照「追踪对象名单」里的名字写，名字后面括号里的说明不要抄@@AUTO_TARGET_NOTE@@",
      "present": true,
@@TAGS_FIELD@@
      "cot": "本轮的推演过程，分点写。基准几类是：时间锚定 / 结算检查 / 防护判定 / 状态演化 / 是否触发受精或着床判定 / 玩家自定义覆盖项；各规则模块还会另外指定它要写哪几行，一并写上。未涉及的就写「不触发」。孕期对象另外加一行「胎数与显怀」：先写你从【上一轮状态】的「胎儿」那一行读到的胎数（单胎 / 双胎 / 三胎…，不许默认成单胎），再写【上一轮状态】的「显怀」那一行给的是已显怀还是未显怀、row2 要不要写肚子（没有那一行时才自己按孕周和胎数判；孕周没跳时间就是「周期 · 怀孕状态」那个数，跳了就是上面加完的那个数）。这一轮正文如果把时间跳到了第二天或更晚，孕周用「周期 · 怀孕状态」那个数加上跳过的天数（7 天算一周、不满一周按天算），按加完的周数判显怀与身体状态，不要拿跳之前的周数判。这一轮要先把加法在 cot 里写出来，写成三步：第 A 天 ＋ 跳过天数 ＝ 第 B 天 ＝ 孕 X 周+Y 天（A 就是「周期 · 怀孕状态」括号里那个天数），写完再判显怀。",
      "vars": {
@@RACE_CAPS@@
@@IMPREGNATOR_XENO@@
        "emergency_pill": "true 或 false，本轮这个对象有没有吃事后紧急避孕药。只有剧情明确写了才填 true，没发生就填 false",
@@MATING_FIELD@@
@@CLEAN_FIELD@@
@@IMPLANT_FIELD@@
        "Story_Date": "这一楼结束时剧情是哪一天，照系统给的那种写法写（例如 @@DATE_EXAMPLE@@）。判据不是「正文有没有印着一串日期」，而是「你能不能看出这一楼结束时是哪天」：时间栏、日期字样、你依据上一轮日期加上「十小时后」「第二天早上」「三天后」这类跨度推出来的结果，都算看出来。一楼里出现两个时间戳时填这一楼结束时的那个。填了这一格，Story_Days_Passed 就填 0。实在看不出是哪一天才留空",
        "Story_Days_Passed": "这一楼相对上一轮过了几天，只填数字：睡了一夜到天亮 = 1，「第二天」= 1，「三天后」= 3，「十小时后」跨过了午夜 = 1、没跨 = 0，同一天里从下午到傍晚 = 0，完全看不出时间变化 = 0。判断时先看所有线索（时间栏、钟点、相对说法、事件跨度），不要因为「没写具体日期」就当成 0。上面那格填了日期时，这里填 0",
@@STORY_TIME@@
        "Cycle_Start_Date": "对象上次来月经（或上次周期开始）是哪一天，写法同上（例如 @@DATE_EXAMPLE@@）。只在剧情确实交代了才改；没交代就留空，不要照抄上一轮的值",
@@FERTILITY_TIER@@
@@AWARENESS_TIER@@
@@AWARENESS_EVENT@@
      },
@@CONCEPTION_BLOCK@@
      "profile": {
        "minor": "当前防护: …（时间那半与「近期风险」那半由系统补，你不要写）",
        "calc": "计算过程 | 判定结果。不要写表情符号。",
        "d5": "意识状态。加载了 [意识状态演化] 时只写后半截（致孕方知情情况：尚未知晓致孕方身份 / 已知晓致孕方身份（名字）），前半截那个状态值由系统按剧情事件推进，你不用写；没加载那个模块时整条填「未加载」",
        "d6": "胎儿状态。未孕填「无」；系统还没把胎数 / 性别判给你时（刚着床那一轮）也只填「无」，不许自己写胎数、同卵异卵、性别、孕周或发育进度；判好之后胎数与各胎性别照抄系统给的，种族与发育描述按模块规则写。平时不要输出这一格：它不是每轮都要写的状态，只有系统在提示词里点名要你写时才填（判出胎数那一轮、血脉遗传那一轮、分娩那一轮）；没点名时连这个键一起省略，不要填空字符串、不要照抄、不要为了补全而写；面板照旧显示由系统维护的那份，不要为了填它去编",
        "fetus_note": "胎儿概述里的生长情况，一句话。看【上一轮状态】的「胎儿生长情况」那一行：『上次写过』是上次写这句时哪一档，『上一轮结束时』是上一轮结束时的孕周和档（这是起点，不是这一楼的）。按这一楼写了多久 / 跳了多久，从「上一轮结束时」往后算这一楼结束时的孕周和档；再跟「上次写过」比，两档不同就必须照【上一轮状态】的「胎儿生长情况」那行给的「这一档的句子」写一句（这一句不是可选项，不许省略；抄的是冒号后面那一句，不要把表头「孕 X-Y 周」一起写进去，孕周在上面那行已经有了）；那行没给句子时照正文孕周表里当前档的原句写；两档相同必须把这个键整个省略，不许每轮都写；表里还没有当前这一档也省略。只填这一句，不要写胎数、性别、致孕方、种族、显性、隐性、天赋、强度，也不要重写 d6",
        "d7": "泌乳状态。未加载相关模块时整条填「未加载」",
        "row1": "状态条一：只写体内这一层的客观状态（器官、腺体、内分泌、体温、体内的液体与量），不写体表、不写主观感受、不写时间与周期定位，也不写胎儿、胚胎的状态、发育与孕周。具体写什么、按哪一档写，看对应模块的规则",
        "row2": "状态条二：只写体表可见的即时表现。【孕期：显怀以【上一轮状态】的「显怀」那一行为准（没有那一行时才按 [显怀] 模块判）；已经显怀时这一格第一句先写肚子（轮廓 / 衣料贴着的样子 / 动作时的变化），再写皮肤与痕迹；没到显怀就整段不提肚子。】先看【上一轮状态】的「精液量」那一栏：写着「空」「残留」「少」时，不写精液撑出来的鼓起或轮廓（残留只是清洗后的余量，基本无感）；这条只管精液，怀孕显怀之后的肚子照常按孕周写；写着「中」「多」「满」时，才按「体内精液」那一栏写这一档的体表。这一格写的是这一轮结束时的状态：这一轮报过清洗的，不写精液撑出来的鼓起或轮廓（洗完剩多少由系统算，不要猜）；怀孕的肚子照常写；报过内射的，按内射之后的量写，不要照抄上一轮那一档的现成句；拿不准就写得比上一轮轻，不要写得比上一轮更鼓。【上一轮状态】里「体内精液」那一栏写着这一档有多满、体表看得出来什么：先按它判断这一档的程度，体表那段按 cot 里写的那句这一轮的画面来写（静止时的轮廓、衣料贴着的样子、动作时的变化都算，不要每轮同一个角度）；没那一栏就照常写。非人形 / 卵生 / 虫族这类没有寻常肚子的对象，按它自己的载体写（体内卵群 / 卵囊 / 育囊这类）。【上一轮状态】里有「身体痕迹」那一栏时，row2 只挑最显眼的 1 到 3 处写（新留下的、或剩的夜数还多的优先），其余不必罗列；部位与类型照抄那一栏，语气按「约剩几夜」定（剩得多写还明显、剩一两夜写快看不出）；不许写账上没有的部位或类型；也不许说「变淡、消退、好多了」，除非那一栏里对应的条目确实比上一轮轻了（拿不准就照原样写现在是什么样）。怀孕的肚子只在显怀之后才写：什么时候算显怀、按胎数各是多少周、人外怎么折算，一律按 [显怀] 模块，这一格不另写周数；到了该显怀的周数就必须写肚子（轮廓、衣料、动作时的变化都算），不许整段只写印记和皮肤；也不许拿「孕早期」「腹胀」当理由写怀孕的肚子。由「体内精液」那一栏撑出来的轮廓要按显怀分开写：还没显怀时照那一档写轮廓，但只能写成体内的量造成的（衣料下的轮廓、绷紧、晃动），不许写成「因孕期隆起」「怀孕显怀」这类归因；已经显怀之后，肚子大小只按孕周写，这一栏不再改变外观大小，只写更满、更沉、更紧（衣料绷紧、下腹坠、走动晃动、坐下顶着），不许写成又大了一圈或被精液撑大；精液量是空 / 残留 / 少时，不许把肚子写成被精液撑出来的样子（不写「被精液撑起」「因积存的量鼓起」这类归因）；怀孕显怀之后，怀孕的肚子照常按孕周写，不受这一条限制",
        "row3": "状态条三：只写最近这一次性行为（时间戳 & 人物 & 事件），没有就填「无」；不要写以前的、也不要写多条，历史由系统自己记；人物只写名字（不写男方 / 女方 / 对方），事件像一句记录（做了什么、有没有射进去、有没有防护），不写器官动作与体位细节；同一个人的同类连续行为可以合并成一条、时间写区间",
      },
@@TRACES_FIELD@@
@@ZONES_FIELD@@
      "judgment": {
        "impregnatorCandidates": ["这一轮受孕窗口内的候选致孕方名单（一层数组，直接写人名）：如 [\"示例一\",\"示例二\"]。只是名单；锁定由系统掷，你不要自己填锁定结果"],
@@IMPREGNATOR_SOURCE@@
      },
      "Cycle_Event": "无 / 新周期开始 / 已分娩 / 妊娠终止（只在剧情明确写了月经来潮、分娩、流产 / 堕胎 / 死胎时填对应那个；到点该结算的时候由系统自己做，不用你报）",
@@PREGNANCY_VERDICT@@
      "period": null,
      "note": "一句话总结本轮变化，给玩家看的"
    }
  ]
}



关于 rollsUsed：
- 你从「本轮随机数池」里取了几个随机数，这里就写几条。
- 一个都没取就填空数组 []。
- 这个字段是用来对账的：系统会拿它和本轮池子逐个比对（编号必须是池子里真有的那个；值不用你写，系统自己按编号去池子里查）。编一个池子里不存在的编号会被标出来。
- ⚠️ 只报你真的取用过的：没取就不要填，不要为了让字段好看而补几条。

关于 newFaces：
- 这一轮剧情里出现过、又不在「追踪对象名单」里的人，在这儿报一条他的名字和种族。这一格只是先登记名字：落成「只登记了名字的对象」，不进推演名单。
- 只报真的参与进这一轮剧情的：有名字、这一轮真的在剧情里露面的角色就报，还没有发生身体相关的事也照报；只是被提一句名字的路人、只在设定或回忆里一带而过的人不要报。
- 只报名字、种族、种族的依据这三样。身体状态那些一概不要报，那是「追踪对象名单」里的人才有的一份。
- 报过的再报一遍也没关系，系统自己会去重；实在没有就填空数组 []。

关于 judgment 字段：
- 受精判定的时机与判定值都由系统自己掌握（按周期日算：受孕窗口结束之后自动判定），你不用判断时机，也不用在 judgment 这一段里报率。
- 你只报 impregnatorCandidates：这一轮受孕窗口内的候选致孕方名单，直接写人名。
- 判定由系统掷：你只报事实，不要自己掷、不要自己下结论。

关于 period 字段：
- 不需要「生理监测」那一页时填 null。
- 需要时，只报这一轮真的发生过的经期表现。流量 / 颜色 / 质地 / 痛经 由系统按这个人的档位和第几天自己算，你不要输出它们：
  { "items": ["腰酸", "乏力"], "off": [{"what": "恶心", "why": "吃坏了东西"}] }
- items 只能从【本轮可报的经期表现】里挑（那一行会随状态一起发给你）。那一行写着「还没勾任何一条」时，就按正文里真的写到的表现报，名字照正文写。
- 一条都没有就填空数组 []。
- 清单里没有、但剧情里真的出现了的，写进 off，并写一句原因（吃了什么、受凉、生病这类）。经量 / 痛经 要临时改档也写进 off，用 to 写变成哪一档：{ "what": "痛经", "to": "轻", "why": "吃了止痛药" }。
  · 默认只算到「今天结束」：系统会把它记着，今天之内不用再重复报；到了第二天自动清掉。
  · 想让它撑到「这次经期结束」，加 "duration": "经期"：{ "what": "痛经", "to": "轻", "why": "吃了止痛药", "duration": "经期" }。
  · 药效过了、或者这一项已经好了，加 "cleared": true 把它撤掉：{ "what": "痛经", "cleared": true }。不写 what ＝ 全部撤掉。
  · 同一项今天又出现了就照常再报一次（带上 to / why）；系统会更新它，不会叠成两条。
- day（周期第几天）不在这个契约里：由系统按剧情日期自己算，你不要输出它。

关于 present 字段：
- 填 true 或 false：本轮剧情里这个对象是否出场（名单里的人不一定每轮都出现）。

@@CONCEPTION_NOTE@@

关于 d1~d9 的写法：
- 这一节里凡是写着「由系统算 / 由系统填」的格子，都表示你不需要输出它（那些格子由系统按已有数据自己填）。
- d6 只填「值」，不要带「胎儿状态 |」这种标签，标签由系统自己补。
- 系统没给你的数（判定值、掷出多少、成功与否、着床天数、胎数、同卵异卵、性别、孕周）一律不许自己写，也不许在 calc 里编一个数：那些以系统回给你的那份为准。孕周这一项有一个例外：这一轮正文如果把时间跳到了第二天或更晚，孕周按「周期 · 怀孕状态」那个数加上跳过的天数算（7 天算一周、不满一周按天算），算出来的那个周数只用于这一轮的显怀与身体状态；没有时间跳跃时照旧照抄系统的数，calc、d6、row1 里也照旧不许写孕周。刚着床那一轮系统还没判胎数 ⇒ d6 写「无」，calc 里也不要写「掷出多少、着床成功」这种还没给你的结论。
- 其中 d1 不在这个契约里：阶段基础率由系统自己按周期日算，你不用输出它。
- d4（致孕方）也不在这个契约里：受精成功时由系统掷定并锁定，你不用输出它。
- d2（累计受孕率）也不在这个契约里：数值和状态标注都由系统自己算，你不用输出它。
- d3（卵子质量）也不在这个契约里：由系统按这个对象的种族与档位自己算，你不用输出它。
- d8（生产次数）也不在这个契约里：系统按孩子账本自己数（死胎不计入），你不用输出它，也不要在别处写一个数。
@@ZONES_NOTE@@
- d5、d7 例外：这两项可能整条未加载，所以如果你要输出内容，请写成「标签 | 值」的形式，
  例如 "意识状态 | 已确认怀孕 · 已知晓致孕方身份（示例一）"；未加载时直接写 "未加载"。

@@ACHIEVEMENTS_NOTE@@`;

/**
 * 「身体痕迹」那一整块契约文本 —— 由 `buildContract()` 按**模块总开关**决定插不插 ✓
 *
 * ★★ 2026-10-15（痕迹那个模式没开，推演报告那一行却印出两个对象）——
 *   原来这一块是**常驻**的：模块关着（出厂就是关的）时契约里照样问 traces
 *   ⇒ 模型老实报了两条 ⇒ 面板「最近一次推演」那一行印出 [object Object],[object Object] ✗
 *   ⇒ 改成跟 @@ACHIEVEMENTS_FIELD@@ / @@ZONES_FIELD@@ 同一套做法：模块关 ⇒ 这一格写 null ✓
 *   ⚠️ 里面的 @@TRACE_CONSTITUTION@@ 由 buildContract 在后面替换（顺序：先插这块、再换它 ✓）
 */
const TRACES_FIELD_TXT = [
    '      "traces": {',
    // 阴道口的精液残留也能算身体痕迹吗⇒ 不算：那是体液、洗一下就没了，
    //   而且精液另有自己那套账 ⇒ 这一格只收皮肤上的印记 ✓
    '        "new": [ { "part": "部位", "kind": "类型（皮肤上的印记：吻痕 / 咬痕 / 指痕 / 抓痕 / 掌印 / 勒痕 / 摩擦红肿 / 刀痕）", "level": "轻度 或 中度 或 重度 或 深层" } ] （精液 / 爱液 / 体液残留不算痕迹，不要报；衣物痕迹、肌肉酸痛这类体感也不要报）',
    '        "intervention": "本轮有没有用外部恢复手段，如 无 / 轻度(止痛消肿) / 中度(特效药治愈魔法) / 重度(高阶治愈科技修复)"',
    '@@TRACE_CONSTITUTION@@',
    '      },',
].join('\n');

/** 身体痕迹模块的总开关（读不到就当关 —— 契约口径宁可少问 ✓） */
function traceModOn() {
    try { return isModuleOn('body_trace'); } catch { return false; }
}

/**
 * 按「字段开关」生成输出契约。
 *
 * 关掉的字段整个从契约里删掉 —— 推演引擎就不会去算、也不会去写，
 * 省下来的是实打实的输出 token，面板上也不会再出现那一行。
 */
function buildContract(roster = []) {
    // 每个字段在契约里对应的整行（含缩进）。
    // ⚠️ title 不在这里 —— 它已从契约里删掉了：
    //   插件按 Is_Pregnant 就能算出标题（见 serialize.js 的 normalizeTitle），
    //   让模型写只会多一个出错点。
    const LINES = {
        minor: '        "minor": "当前防护: …（时间那半与「近期风险」那半由系统补，你不要写）",',
        calc: '        "calc": "计算过程 | 判定结果。不要写表情符号。",',
        d5: '        "d5": "意识状态。加载了 [意识状态演化] 时只写后半截（致孕方知情情况：尚未知晓致孕方身份 / 已知晓致孕方身份（名字）），前半截那个状态值由系统按剧情事件推进，你不用写；没加载那个模块时整条填「未加载」",',
        d6: '        "d6": "胎儿状态。未孕填「无」；系统还没把胎数 / 性别判给你时（刚着床那一轮）也只填「无」，不许自己写胎数、同卵异卵、性别、孕周或发育进度；判好之后胎数与各胎性别照抄系统给的，种族与发育描述按模块规则写。平时不要输出这一格：它不是每轮都要写的状态，只有系统在提示词里点名要你写时才填（判出胎数那一轮、血脉遗传那一轮、分娩那一轮）；没点名时连这个键一起省略，不要填空字符串、不要照抄、不要为了补全而写；面板照旧显示由系统维护的那份，不要为了填它去编",',
        fetus_note: '        "fetus_note": "胎儿概述里的生长情况，一句话。看【上一轮状态】的「胎儿生长情况」那一行：『上次写过』是上次写这句时哪一档，『上一轮结束时』是上一轮结束时的孕周和档（这是起点，不是这一楼的）。按这一楼写了多久 / 跳了多久，从「上一轮结束时」往后算这一楼结束时的孕周和档；再跟「上次写过」比，两档不同就必须照【上一轮状态】的「胎儿生长情况」那行给的「这一档的句子」写一句（这一句不是可选项，不许省略；抄的是冒号后面那一句，不要把表头「孕 X-Y 周」一起写进去，孕周在上面那行已经有了）；那行没给句子时照正文孕周表里当前档的原句写；两档相同必须把这个键整个省略，不许每轮都写；表里还没有当前这一档也省略。只填这一句，不要写胎数、性别、致孕方、种族、显性、隐性、天赋、强度，也不要重写 d6",',
        d7: '        "d7": "泌乳状态。未加载相关模块时整条填「未加载」",',
        row1: '        "row1": "状态条一：只写体内这一层的客观状态（器官、腺体、内分泌、体温、体内的液体与量），不写体表、不写主观感受、不写时间与周期定位，也不写胎儿、胚胎的状态、发育与孕周。具体写什么、按哪一档写，看对应模块的规则",',
        row2: '        "row2": "状态条二：只写体表可见的即时表现。【孕期：显怀以【上一轮状态】的「显怀」那一行为准（没有那一行时才按 [显怀] 模块判）；已经显怀时这一格第一句先写肚子（轮廓 / 衣料贴着的样子 / 动作时的变化），再写皮肤与痕迹；没到显怀就整段不提肚子。】先看【上一轮状态】的「精液量」那一栏：写着「空」「残留」「少」时，不写精液撑出来的鼓起或轮廓（残留只是清洗后的余量，基本无感）；这条只管精液，怀孕显怀之后的肚子照常按孕周写；写着「中」「多」「满」时，才按「体内精液」那一栏写这一档的体表。这一格写的是这一轮结束时的状态：这一轮报过清洗的，不写精液撑出来的鼓起或轮廓（洗完剩多少由系统算，不要猜）；怀孕的肚子照常写；报过内射的，按内射之后的量写，不要照抄上一轮那一档的现成句；拿不准就写得比上一轮轻，不要写得比上一轮更鼓。【上一轮状态】里「体内精液」那一栏写着这一档有多满、体表看得出来什么：先按它判断这一档的程度，体表那段按 cot 里写的那句这一轮的画面来写（静止时的轮廓、衣料贴着的样子、动作时的变化都算，不要每轮同一个角度）；没那一栏就照常写。非人形 / 卵生 / 虫族这类没有寻常肚子的对象，按它自己的载体写（体内卵群 / 卵囊 / 育囊这类）。【上一轮状态】里有「身体痕迹」那一栏时，row2 只挑最显眼的 1 到 3 处写（新留下的、或剩的夜数还多的优先），其余不必罗列；部位与类型照抄那一栏，语气按「约剩几夜」定（剩得多写还明显、剩一两夜写快看不出）；不许写账上没有的部位或类型；也不许说「变淡、消退、好多了」，除非那一栏里对应的条目确实比上一轮轻了（拿不准就照原样写现在是什么样）。怀孕的肚子只在显怀之后才写：什么时候算显怀、按胎数各是多少周、人外怎么折算，一律按 [显怀] 模块，这一格不另写周数；到了该显怀的周数就必须写肚子（轮廓、衣料、动作时的变化都算），不许整段只写印记和皮肤；也不许拿「孕早期」「腹胀」当理由写怀孕的肚子。由「体内精液」那一栏撑出来的轮廓要按显怀分开写：还没显怀时照那一档写轮廓，但只能写成体内的量造成的（衣料下的轮廓、绷紧、晃动），不许写成「因孕期隆起」「怀孕显怀」这类归因；已经显怀之后，肚子大小只按孕周写，这一栏不再改变外观大小，只写更满、更沉、更紧（衣料绷紧、下腹坠、走动晃动、坐下顶着），不许写成又大了一圈或被精液撑大；精液量是空 / 残留 / 少时，不许把肚子写成被精液撑出来的样子（不写「被精液撑起」「因积存的量鼓起」这类归因）；怀孕显怀之后，怀孕的肚子照常按孕周写，不受这一条限制",',
        // ★ 2026-11-09（甲方案）：**row3 不再让模型写** ——
        //   近期性行为那一行由插件按 sex_events 自己渲染（见 store 的 applySexEventLog）。
        //   两份都由模型写的时候，它少报一份，界面就和累计受孕率打架 ✗
    };

    let out = CONTRACT_TEMPLATE;
    // ★ 契约里那个"日期长什么样"的例子要**跟着写法走** ——
    //   不然世界写「第三轮·孟春·初七」，契约却在教模型写「1年01月01日」✗
    //   （两条路插件其实都认，但教错了模型容易写飘 ✓）
    //   ⚠️ 出厂写法下这里渲染出来**正好还是 `1年01月01日`** ⇒ 老行为一字不变 ✓
    try {
        out = out.replace(/@@DATE_EXAMPLE@@/g, formatFictionDate({ y: 1, m: 1, d: 1 }, activeCalendarNow()));
    } catch { out = out.replace(/@@DATE_EXAMPLE@@/g, '1年01月01日'); }
    // ★★ 2026-11-12：自动追踪模式下，新角色**必须写进 targets 才会被追** ——
    //   以前模板里 targets.name 写着「别的对象照名单里的名字写」，而末尾【自动追踪提示】
    //   又说「可以在 targets 里额外增加一条记录」，两句话直接打架 ⇒ 模型各挑一半：
    //   守规矩的只往 newFaces 报名字（那里只建轻档、永远不进推演），敢越界的才进 targets
    //   ⇒ 同一版插件，有人能被自动追、有人不能，换模型结果也不一样 ✗
    //   现在按模式把话说死：自动模式点名"新角色写 targets"，其他模式不提这件事 ✓
    const _autoMode = (() => { try { return settings().targetMode === 'auto' || settings().targetMode === 'autoFemale'; } catch { return false; } })();
    out = out.replace(/@@AUTO_TARGET_NOTE@@/g, _autoMode
        ? '；自动追踪模式下，按【自动追踪提示】新加的角色也写在这里，而且这一条要写完整'
        : '');
    out = out.replace(/@@NEWFACE_TRACK_NOTE@@/g, _autoMode
        ? '。这一格只登记名字和种族，不进推演名单；要正式追的新角色按【自动追踪提示】写进 targets'
        : '。这一格只登记名字和种族，不进推演名单');
    // ★ 钟点 ——
    //   历法那档是「**不记钟点**」时**整行不问**（省 token ✓，也免得模型瞎编 ✓）
    try {
        out = out.replace('\n@@STORY_TIME@@', timeUnitNow() === 'none' ? '' : ('\n'
            + '        "Story_Time": "这一楼结束时剧情是几点，写成 24 小时制、像 13:05 这样。这一楼里出现了具体钟点（正文叙述、时间栏、界面上显示的时间都算）就必须照抄那个数字，不四舍五入、不自己补分钟，一楼有多个就取这一楼结束时的那个（通常是最靠后的）；这一楼里没有具体钟点（只写了早上、傍晚这种模糊说法，或者根本没提）就按这一楼发生的事估一个合理的钟点填进来，不套固定表；一点都估不出来就留空，下一轮再补",'));
    } catch { out = out.replace('\n@@STORY_TIME@@', ''); }
    // ★ 受孕体质档：**只在名单里还有人没定过档时**问那一行 ——
    //   定过档就不问了（省 token，而且定过的值也不该一轮一个数地飘 ✓）
    //   ⚠️ 用户本人（{{user}}）那份不参与：他的身体补丁存在全局设置里（见 params.js 那段说明 ✓）
    const needTier = (roster || []).some(t => needsFertilityTier(t?.key));
    // ★ 2026-11-13（第六批）：精子致孕力 / 存活两格同样只在「还有人没定过」时才问 ——
    //   2026-11-12 定的口径：非 {{user}} 角色由插件自己判，判据是**角色设定与长期体质**，
    //   不能拿这一楼的临时状态判（跑累了气喘吁吁就判弱 ✗）
    const needSpermPower = (roster || []).some(t => needsSpermPowerTier(t?.key));
    const needLifeTier = (roster || []).some(t => needsLifeTier(t?.key, 'sperm') || needsLifeTier(t?.key, 'egg'));
    const tierLines = [];
    if (needTier) {
        tierLines.push('        "fertility_tier": "受孕体质档：很弱 / 弱 / 标准 / 强 / 很强（只填这五个词之一）。按这个对象的角色设定，判它自己作为受孕方时的生育能力强弱（它决定这个人的卵子质量），拿不准填「标准」",');
    }
    if (needSpermPower) {
        tierLines.push('        "sperm_power_tier": "精子致孕力档：很弱 / 弱 / 标准 / 强 / 很强（只填这五个词之一）。按这个对象的角色设定，判它作为致孕方时精子有多容易让人怀上，拿不准填「标准」。判据只能是角色设定与长期体质，不能拿这一楼的临时状态判（比如刚累得气喘吁吁就判弱）。已经定过档的对象留空",');
    }
    if (needLifeTier) {
        tierLines.push('        "sperm_life_tier": "精子存活档：很短 / 短 / 标准 / 长 / 很长（只填这五个词之一）。按这个对象的角色设定，判它的精子在体内大概能活多久，拿不准填「标准」。判据同上，不按这一楼的临时状态判。已经定过档的对象留空",');
        tierLines.push('        "egg_life_tier": "卵子存活档：很短 / 短 / 标准 / 长 / 很长（只填这五个词之一）。按这个对象的角色设定，判它的卵子排出来后大概能受精多久，拿不准填「标准」。判据同上，不按这一楼的临时状态判。已经定过档的对象留空",');
    }
    out = out.replace('\n@@FERTILITY_TIER@@', tierLines.length ? '\n' + tierLines.join('\n') : '');
    // ★ A3：**察觉档位**也一样问一次（角色设定：它对自己身体变化察觉得早还是晚）——
    //   问的时机照正文那句「首次受孕成功时……选定一档」⇒ **只对已经怀上的对象问** ✓
    //   之后「该不该怀疑 / 该不该确认」由插件按设置里那张表算（见 store.js 的 awarenessStateOf ✓）
    const needAwareTier = (() => {
        try {
            if (!isModuleOn('awareness')) return false;
            return (roster || []).some((t) => isPregnant(t) && needsAwarenessTier(t?.key));
        } catch { return false; }
    })();
    out = out.replace('\n@@AWARENESS_TIER@@', needAwareTier ? '\n' + [
        '        "awareness_tier": "察觉档位：极早 / 较早 / 普通 / 较晚 / 极晚 / 几乎到生产（只填这六个词之一）。按角色设定判它对自己身体变化的察觉早晚：对身体高度关注 / 有医学知识 / 会主动验孕 ⇒ 极早；关注自身健康、有一定生理常识 ⇒ 较早；普通 ⇒ 普通；注意力被别的事占着 ⇒ 较晚；长期忽略身体信号 / 处境特殊 ⇒ 极晚；几乎到生产才意识到（长期没往怀孕上想，或者把身体变化当成别的原因）⇒ 几乎到生产。拿不准填「普通」。这一格只在第一次怀孕时问你一次；以后剧情或设定上有了更准的判断，可以在那一轮的 vars 里再报一次，系统以你新报的为准",',
    ].join('\n') : '');
    // ★ A3：「剧情强制提前」—— 验孕 / 就医 / 他人告知这类**只有剧情知道的事实**，
    //   让引擎报一次，插件记着（只前进不后退 ✓）；已经到"已确认"就不用问了（省 token ✓）
    const needAwareEv = (() => {
        try {
            if (!isModuleOn('awareness')) return false;
            return (roster || []).some((t) => {
                if (!isPregnant(t)) return false;
                try { return awarenessStateOf(t.key) !== '已确认怀孕'; } catch { return true; }
            });
        } catch { return false; }
    })();
    out = out.replace('\n@@AWARENESS_EVENT@@', needAwareEv ? '\n' + [
        '        "awareness_event": "本轮剧情里有没有让这个对象提前察觉怀孕，只填这几个词之一：无 / 怀疑 / 确认。验孕、就医、他人告知、身体明显变化引起它主动怀疑，都算；只是身体有反应而它没往怀孕上想，填「无」。已经确认过之后不用再报。⚠️【上一轮状态】里的「察觉参考」只是按档位给写作的参考，不是事件：不能因为参考到了这个阶段就报怀疑 / 确认，只有这一轮剧情真的写了才算",',
    ].join('\n') : '');
    // ★ 种族 ＋ 那几格能力只在还没定过时问一次 ——
    //   它们是角色设定（一次说清、不会每轮变）⇒ 玩家在面板上锁了三态、或推演报过一次，
    //   插件就记住不再重复问 ✓（跟上面那条 `fertility_tier` 完全同一套做法 ✓）
    //   ⚠️ 要害在于：**要的是"第一次就完全知道这个对象是什么种族"** ✗
    //      不是"每轮重问" ⇒ 所以那两格的说明必须**把判据写死**（优先读世界书 / 角色描述 /
    //      名单设定；不许留空、不许写「未知」）＋**留一条改判通道**（剧情揭晓时可以再报一次，
    //      系统以新的为准 ✓ —— 见下面 store.js 里"没回传就沿用上次、回传了就用新的" ✓）
    const needCaps = (roster || []).some((t) => needsRaceCaps(t?.key));
    out = out.replace('\n@@RACE_CAPS@@', needCaps ? '\n' + [
        '        "race": "该对象的种族。优先看世界书设定 / 角色描述 / 名单里写的设定，那里写明了就以它为准；没写明再按剧情线索判。必须给一个明确的种族名，不要留空、不要写「未知」。以作者设定里的真相为准，不要以剧情里其他角色的认知为准：剧情里有人在装、或者身份还没揭晓，也照样按设定里的真相填。这几格一般只问一次：如果你以后从剧情里知道了更准的答案（身世揭晓 / 变身 / 混血），就在那一轮的 vars 里再报一次，系统会以你新报的为准",',
        '        "is_xeno": "true 或 false，这个对象算不算人外。人外的意思是「不是人类」，而且只看它自己，跟它旁边站着谁无关：一个哥布林对人类来说不是人类，它自己也照样是人外；反过来，旁边全是人外也不改变「这个对象是人类」这件事。判据：世界书 / 角色描述 / 名单设定里有没有非人线索（种族名不是人类、有角耳尾翅膀鳞片、世界观里本来就有人外），有就填 true；写明是人类、或者所有材料都确实没提种族，才填 false。别管种族是不是原创：兽人、机器人、触手、原创种族、混血非人…都算",',
        '        "race_source": "上面那个种族是怎么来的，只填这三个词之一：设定（世界书 / 角色描述 / 名单设定里明写了真相）／推断（设定没写，从剧情或角色卡推的）／存疑（材料里确实没写、也推不出来）。判不出来就写「存疑」，系统下一轮还会再问一次",',
        // ★★ 2026-11-10（需求方报：男 {{user}} 被模型判成能怀，面板冒出排卵期）——
        //   旧判据写的是「只有明确写了不能才填 false，其余一律倒向能怀」⇒
        //   **把常识也当成拿不准**，还固定倒向"能怀"：男性、没写生育能力的角色全被算成能怀 ✗
        //   ⇒ 方向翻过来：按正常生理判（女能怀、男不能怀），人外照自己的设定判；
        //     只有设定明写能怀（双性 / 性转 / 单性种族这类例外设定）才填 true；
        //     "拿不准"收窄到**连性别都判不出来**那一档（那时才保守填 true）。
        //   ⚠️ 人外只能出现在"不许默认能怀"那一侧：列进"能怀"的例子，模型就会看见人外就填 true ✗
        '        "can_be_pregnant": "true 或 false，这个对象能不能怀孕。判据按正常生理来：女性能怀、男性不能怀。人外、原创种族也一样，按它自己的设定判，不许因为它是非人类就填 true。设定、世界书或剧情里明确写了这个对象能怀的（双性、性转、单性种族这类本身就是例外的设定），照它写的填 true。连性别都判不出来的时候才填 true，别把「没写明」当成能怀",',
        // ★★ 2026-11-10（需求方定的）：这格不能硬套男女两档 —— 世界里有扶她、双性、
        //   无性别、单性种族、人外，还有我们没想到的其他性别 ⇒
        //   判据只问"它有没有能致孕的那套生殖结构"，按它自己的设定判 ✓
        '        "can_impregnate": "true 或 false，这个对象能不能让别人怀孕。按它自己的设定判：有能致孕的生殖结构才填 true，没有就填 false。女性一般没有、男性一般有，但扶她、双性、无性别、单性种族、人外以及别的性别都照它自己的写法判，别硬套男女两档。连它的身体构造都判不出来的时候才填 true（保持默认）",',
        '        "can_bear_xeno": "true 或 false，这个对象能不能怀上非人类的孩子，这是世界观设定。判据和上一条一样",',
        // ★★ 2026-11-10（需求方定的）：有没有月经要当**独立的一格**问，别再塞进能不能怀孕 ——
        //   怀不上 ≠ 没有周期（不孕症的女性照样有月经），两件事各问各的 ✓
        '        "has_cycle": "true 或 false，这个对象有没有月经（生理周期）。判据跟「能不能怀孕」同一套：女性有、男性没有；无性别、单性别种族、双性、人外都按它自己的设定判，不许因为它是非人类就填 true。连性别都判不出来的时候才填 true（保持默认那一档）",',
    ].join('\n') : '');
    // ★ **这一胎的另一个亲代算不算人外** —— 只在"已经怀上、还没报过"时问一次 ✓
    //   （人类妈妈 ＋ 人外爸爸那一胎，混血的孕期 / 遗传说明必须照发；见 prompt.js 的 xeno 门控 ✓）
    // ★★ 2026-11-08（三张人外规则退场）：这一格从「属于哪一边」缩回「是不是人外」——
    //   东西两张表已经删了，胎数 / 性别 / 发育改由图鉴条目判，不再需要"挑哪张表"✓
    //   ⇒ 只问「人类 / 人外」，一个事实源就够了 ✓
    //   ⚠️ 剧情还没交代那个亲代是什么种族 ⇒ 留空：插件下一轮还会问（这就是改判通道 ✓）
    const needImpXeno = (roster || []).some((t) => needsImpregnatorXeno(t?.key));
    out = out.replace('\n@@IMPREGNATOR_XENO@@', needImpXeno ? '\n' + [
        '        "impregnator_xeno": "这一胎的另一个亲代是不是人类以外的种族，只填这两个词之一：人类 / 人外（人外＝不是人类，跟对谁而言无关）。看世界书 / 角色描述 / 剧情里那个亲代的种族：是普通人类就填「人类」；兽人 / 精灵 / 恶魔 / 龙凤麒麟 / 妖族这类非人类就填「人外」。剧情还没交代那个亲代的种族就留空，系统下一轮还会问；以后知道了更准的答案，可以在那一轮的 vars 里再报一次，系统以你新报的为准。只在系统问你这一格时填，之后系统自己记着，不用每轮报",',
    ].join('\n') : '');
    // ★★ 分层插图：**这一轮清理过没有** ——
    //   只在"这个名单里还有人**体内有精液量**"时才问 ✓（干净的时候**一个字都不发** ✓）
    //   为什么要问：插图那张「中出」要贴到"剧情明确清理"为止，
    //   而"清理"是**只有剧情知道的事实** ⇒ 必须问它 ✓（档位怎么降由插件算 ✓）
    const needClean = (roster || []).some((x) => {
        try { return spermLoadTierOf(x?.key) !== 'empty'; } catch { return false; }
    });
    out = out.replace('\n@@CLEAN_FIELD@@', needClean ? '\n' + [
        '        "cleaned": "true 或 false，本轮剧情里有没有洗过。算：洗澡、冲澡、淋浴、泡澡（哪怕正文只写「去洗澡」「洗了个澡」，没写怎么洗、也没写洗到里面，也照样算一次）、灌洗、用液体冲进去、把里面弄出来。不算：只拿纸巾或毛巾在外面擦（擦腿间、擦外阴、擦股间、擦床单）、只洗手洗脸、换衣服或换床单、精液自己从穴口流出来、只是在心里想洗。这一轮洗过澡、之后又发生了性行为的，这一格填 false，那次洗澡不是事后清理。只写这一轮：上一轮洗过不代表这一轮也洗了，没发生就填 false",',
    ].join('\n') : '');
    // ★★ 2026-11-08：交配后排卵（兔 / 猫这类）—— 只有名单里有这种族时才问这一格 ✓
    //   为什么要单独问：诱导排卵是**交配本身**触发的，跟有没有内射、有没有戴套无关；
    //   `sex_events` 只收"有受孕风险"的那几笔（戴套且精液没进去的不收）⇒ 靠它判断会漏 ✓
    const needMating = (roster || []).some((t) => {
        try { return ovuModeOf(t?.key) === 'induced'; } catch { return false; }
    });
    out = out.replace('\n@@MATING_FIELD@@', needMating ? '\n' + [
        '        "mating": "true 或 false，本轮这个对象有没有发生交配（插入式的性行为，不管有没有防护、也不管最后射没射进去）。有就填 true；只做别的不算，没发生就填 false",',
    ].join('\n') : '');
    // ★★ 植入（2026-10-14）：只在**名单里有人外对象**时问这一格 ——
    //   植入（触手 / 寄生体塞卵）只会发生在人外场次，人类那边一个字都不发 ✓
    //   为什么要问：**只有剧情知道**这一轮是不是真的塞了卵，而植入没有受精判定 ⇒
    //   没有它，`Is_Pregnant` 永远切不到
    const needImplant = (roster || []).some((t) => { try { return isXeno(t); } catch { return false; } });
    out = out.replace('\n@@IMPLANT_FIELD@@', needImplant ? '\n' + [
        '        "implanted": "true 或 false，本轮剧情里有没有发生外部植入：触手 / 寄生体把卵或卵囊直接放进体内这类，不是射精受精。发生了就填 true，没有就填 false",',
    ].join('\n') : '');
    // ★★ 来源 / 分批（2026-10-14）：只在真的可能用到时问 ✓
    //   ① 已经有 ≥2 条逐胎锁定（多致孕方 ⇒ 可能分批）
    //   ② 名单里有人外（可能发生植入 ⇒ 要报"植入方"）
    //   ⚠️ 口径：**按批，不逐个**（每个卵都精准那容易算炸）✓ 不是分批就留空 ✓
    // ★★ 「剧情有没有明确给出怀孕结论」（2026-10-20）——
    //   只在"有受精卵在等着床"且当前是「到着床日才掷」那一档时才问 ✓
    //   另一档结果早就定了，再问只会打架；平时一个字都不发（省 token ✓）
    const needVerdict = (() => {
        try {
            if (settings().implantJudgeOnDay === false) return false;
            return (roster || []).some((t) => {
                const j = getOvuJudgment(t?.key);
                return j && j.passed === true && j.implantDays
                    && j.implantPassed !== true && j.implantPassed !== false
                    && j.storyConfirmed !== true;
            });
        } catch { return false; }
    })();
    out = out.replace('\n@@PREGNANCY_VERDICT@@', needVerdict ? '\n' + [
        '      "pregnancy_verdict": "无 / 已确认怀孕 / 已确认没怀孕。只有剧情里真的出现了确认动作（验孕、就诊、魔法感应这类）才填；只是怀疑、没来月经、恶心、疲惫这种一律填「无」。⚠️ 刚受精没几天的阴性结果也要填「已确认没怀孕」，系统自己会判断太早不算数",',
    ].join('\n') : '');
    const needSource = needImplant || (roster || []).some((t) => {
        try { return getImpregnatorLocks(t?.key).length >= 2; } catch { return false; }
    });
    out = out.replace('\n@@IMPREGNATOR_SOURCE@@', needSource ? '\n' + [
        '        "impregnator_source": "这一胎（这批卵）的来源，只在这两种情况下写，其余留空：全是一批就写「植入方：名字」；分成几批就照剧情写「前 30 枚属示例一，后 50 枚属示例二」。只写名字和数量，别写别的；拿不准就留空",',
    ].join('\n') : '');
    // ★★ 「这一轮跳过去的那段时间，名单里的角色是不是亲身经历」—— **只在玩家还没自己定过**时问 ✓
    //   为什么问它：这是**只有剧情知道的事实**（肉身穿越 / 只有灵魂过去 / 被送到十年后 / 真的过了），
    //     而插件不读正文 ✗ ⇒ 按项目那条总原则：只有剧情知道的事实让引擎报、算归插件 ✓
    //   为什么放最外层：它是**整个世界那一次跳跃**的性质（一个答案管这一轮），不是按人各报一份 ✓
    //   ⚠️ 玩家一旦在界面上自己点过那两档 ⇒ 以玩家为准，这一行就不再发（省 token ✓）
    const needBodyExp = (() => { try { return !timeJumpSkipsBodyManual(); } catch { return true; } })();
    out = out.replace('\n@@BODY_EXPERIENCED@@', needBodyExp ? '\n' + [
        '  "time_jump": "只在剧情里的时间真的动了的时候填，只填这几个词之一：无（时间没动）/ 未来·经历（往未来跳，名单里这几个角色亲身经历了这段时间：过夜、真的过了几天、睡过去了）/ 未来·没经历（往未来跳，但身体没经历：肉身穿越到未来、只有灵魂过去、被送到很多年以后这类）/ 过去·没经历（往过去跳，身体没经历：穿越回过去）/ 过去·经历（往过去跳，而且那段经历要作废：时间倒流那类）。⚠️ 如果只有其中几个人跟这个说法不一样（比如绝大多数人真的过了十年，只有某几个是身体没跟着走的），就在后面写上他们的名字，像这样：未来·经历：甲、乙（那几个人按相反的那一档算）。往过去跳时，把那个更早的日期填进 Story_Date",',
    ].join('\n') : '');
    // ★★ 「标签」那一格（只有剧情知道的事实：这个人属于哪一篇 / 是哪一版）——
    //   门控：**有一个对象还没标签**、或者**刚发生过时间跳跃**（换篇就发生在跳跃那一下 ✓）
    //   ⇒ 平时一个字都不发（省 token）✓
    //   ⚠️ 没有预设词表：让它按剧情自己的叫法报 ✓（插件不替玩家定世界观的名字 ✓）
    const needTags = (() => {
        try {
            if (state().tagAskPending === true) return true;
            return (roster || []).some((t) => !String(identOf(t?.key)?.tags || '').trim());
        } catch { return false; }
    })();
    out = out.replace('\n@@TAGS_FIELD@@', needTags ? '\n' + [
        '      "tags": "这个角色属于哪一篇 / 是哪一版，按剧情自己的叫法写（例：未来篇、本篇、十年后）。写法：用「、」或「/」隔开；剧情没交代、或者跟上一轮一样就留空。这只是分类标签，系统拿它给你筛人用，不要写别的",',
    ].join('\n') : '');
    // ★ 问到就清（那个开关只在"刚跳过时间"之后生效一轮 ✓，不然每轮都问、白花 token ✗）
    if (needTags) { try { setTagAskPending(false); } catch { /* 忽略 */ } }
    // ★★ 身体痕迹那一整块：模块总开关关着 ⇒ 契约里这一格写 null（不问 ⇒ 模型也就不会报 ✓）
    //   详见上面 TRACES_FIELD_TXT 的说明
    // ★★ 身体痕迹那一整块：模块总开关关着 ⇒ **契约里连这一格都不出现** ✓
    //   （2026-10-15 先是改成写 null；给了原始回包：写 null 的时候
    //    模型还是会照形状补一个 `"traces": {"new": [], "intervention": null}` ✗
    //    ⇒ 现在整块删掉，并把它写进下面的「本次不需要输出的字段」✓）
    const traceAsk = traceModOn();
    out = out.replace('@@TRACES_FIELD@@\n', traceAsk ? TRACES_FIELD_TXT + '\n' : '');
    // ★ 「恢复体质档」也做成"只问一次"（跟上面的受孕体质档 / 种族那几格同一套做法 ✓）——
    //   它是角色设定，报过就让插件记着；注意这一格在 `traces` 里，所以占位符单独占一行。
    const needCon = (roster || []).some(t => needsTraceConstitution(t?.key));
    out = out.replace('@@TRACE_CONSTITUTION@@', needCon
        ? '        "constitution": "慢 / 标准 / 快，该对象的恢复体质档，判断不了就填「标准」"'
        : '');
    // 「受孕记录」是可选项：关掉就把契约里那一整块去掉，
    //   AI 不会去统计，也就不会多花 token。
    // ⚠️ 这里的标记是**普通文本**，不能用 ${} —— 那在模板字符串里会被当 JS 求值。
    out = out.replace('@@CONCEPTION_BLOCK@@', settings().conceptionLog === false ? '' : [
        '      "sex_events": [',
        '        {',
        '          "by": "致孕方名字（没有明确对象就填 未知）",',
        // ★ 2026-11-09（甲方案）：时间也一起报 —— 这一格就是**近期性行为的唯一来源**，
        //   插件按它排顺序、按它记日期，不再让模型另写一份 row3 ✗
        '          "time": "这一次的剧情时间，照系统的日期写法 + 钟点（像 2019年05月16日 15:32）；正文没给具体时间就留空，系统用这一轮的时间和日期代替",',
        // ★ 2026-11-09：一笔写几回（需求方报过：正文明明是一共四次，模型只在 row3 写了合计）
        '          "count": "这一笔一共几回，只填数字：正文 / 旁白 / 对话里说了总共几次就填几（「一共四次」填 4、「射了三回」填 3）；没写次数就填 1。分开报成几条也行，合在一笔里填次数也行",',
        '          "roll": "这次判定用了池里哪个随机数，如 R3；没用就留空",',
        '          "note": "一句话说明这一次发生了什么，如 在二楼主卧无套内射",',
        '          "amount": "这一次射进去的量，只填这四个词之一：少 / 中 / 多 / 满。一次普通的量写「少」或「中」，明显很多写「多」；剧情写了灌满、射满、全部灌入、顶到最深处射进去这类，一律写「满」",',
        '          "in_womb": "这一次的精液是不是到了子宫那一层，只填 true 或 false。按这一段剧情在讲什么判断：射精时进到了最里面、宫口那一层（子宫口就是子宫的开口，冲在宫口那圈上也算到了这一层）⇒ true；只在外面或浅处 ⇒ false；整段没交代精液到哪儿、也没写到宫口那一层 ⇒ false。这个对象在孕期时一律填 false：宫颈口被粘液栓封着，精液到不了子宫，只会停在阴道里",',
        '          "protection": "这次行为的最终防护情境。判完 [生理周期模块] 的防护情境判定规则之后，报它实际挡住了多少，从这几个词里挑一个：内射 / 外部摩擦 / 套破损 / 套大面积破裂 / 套掉落 / 无套外射 / 前液接触 / 短效避孕药 / 完好无损 / 无受孕风险。最后那个「无受孕风险」专给那些发生了、但跟受孕没关系的行为（口交 / 手交 / 隔着衣物蹭而液体没渗过去 / 没有生殖器接触）：它们照样要记一条，只是不进受孕账。正文用的是表里没有的手段（羊肠套、鱼鳔套、草药、魔法屏障、护盾等）时，按它挡住的程度归到上面最接近的那一档，并在 cot 里写明归了哪一档、为什么；拿不准就归更保守的那一档，但只能在它剧情里确实用过的手段之间挑：一个手段都没用、剧情也没写精液进入体内的，别选「内射」（这一档只用于剧情确实写了精液进入体内的情况，不能靠"没写体外射精 / 没写拔出"倒推）。增量（这一批让累计受孕率涨几个点）由系统按这个词自己算，你不用报数。没有精液射入体内、只写了前液 / 前列腺液流到入口或外阴的，用「前液接触」这一档（它是接触，不是内射）"',
        '        }',
        '      ],',
        // ★ `Cycle_Event` 原来挂在这个**可选的**「受孕记录」块里 ——
        //   关掉受孕记录 ⇒ 契约里连这个字段都不存在 ⇒ 孩子落库与结算换挡一起静默失效 ✗
        //   ⇒ 已经挪到契约模板本体（见 CONTRACT_TEMPLATE），这里不再重复 ✓
    ].join('\n'));
    // ★ **正文里那段说明也要跟着开关走** ——
    //   以前只删了 JSON 结构，而"关于 sex_events：每次性行为都要记一条"那段是无条件发的
    //   ⇒ 玩家关掉「受孕记录」之后，契约自己前后矛盾（一半说不要输出、一半说必须记 ✗）
    out = out.replace('@@CONCEPTION_NOTE@@', settings().conceptionLog === false ? '' : [
        '关于 sex_events：',
        '- 只记本轮发生的，不要重复报之前轮次的（系统自己会累积）。',
        // ★ 2026-11-09（需求方报：模型在 cot 里自己编上一轮账本已计入然后不报）——
        //   账本归系统，模型不该替系统猜"这笔是不是已经记过了" ✗
        '- 账本归系统管：你只报正文里确实发生过的次数与情境，不许用「上一轮已经记过」「账本里已经有了」判断要不要报，去重与对账是系统的事。',
        '- 这一格收所有性行为，不分有没有风险：口交、手交、隔着衣物蹭、只是贴着没有生殖器接触的，也各记一条，protection 写「无受孕风险」，系统只把它们记进记录、不进受孕账。',
        '- 有受孕风险的是这几类：精液进了体内、射在入口或外阴附近，或者前液、隔着衣物渗过去的液体已经到了外阴或入口。',
        '- note 只写这一次发生了什么：在哪、怎么做的、有没有防护、射没射进去。不要写周期阶段名（卵泡期 / 排卵窗口 / 黄体期这类），那是系统自己记的，不是这一次的事。',
        '- 外射那一档也要记（射在体外但确实射了）：protection 写「无套外射」；只是蹭在外阴附近、没插入的写「外部摩擦」。别因为“没射进去”就不记，那等于把这一轮的风险丢掉。',
        '- 隔着衣物渗到也算一笔：精液或前液隔着布料真渗到了外阴、入口或大腿内侧（布料湿透、射在布料上再渗过去），记一条，protection 写「外部摩擦」。只是隔着衣物贴着蹭、液体没渗过去，不算。',
        '- 前液这一档是硬要求，不是可选项：只要剧情里出现前液 / 前列腺液 / 分泌物带着液体流到入口、外阴或大腿内侧，就必须记一条，protection 写「前液接触」，note 里写清是前液。',
        '- 前液和“有没有内射”是两件事：即使你判了无内射、即使没有射精，只要前液出现过，这一笔照样要记。前液是要上报的事件，不是背景细节。',
        '- 只有这一轮连性行为都没有（只是拥抱、睡觉、清洗）才填空数组 []；没有风险的那些也要记，用「无受孕风险」那一档。禁止把【上一轮状态】或「最近性行为记录」里的旧行为当作本轮结果再写一遍。',
        '- 正文、旁白或对话里点明了总次数的，按那个数报进 count；一段剧情里是「这段日子几乎每天」这种区间的，也照实报一条，time 写区间结束那天、count 写这段时日的合计次数。',
        '- “有没有内射”只按剧情真实写出来的算：写了精液进入体内（内射、精液流入体内等）才记一条；只写了插入、只写“结束时仍留在体内”、没写清精液去向的，都按“没有内射”处理，不要用“没写体外射精 / 没写拔出 / 没写避孕手段”去倒推成内射。',
        '- 「中招」由系统按判定结果与锁定结果自己标，你不用管。',
        '- in_womb 按这一段剧情在讲什么判断，不要按字面对词：精液有没有到子宫那一层。判断之前先在 cot 里用自己的话写一句「这一笔射到了哪一层，依据是正文哪一处」，再填 true / false。只写到插入、整段没交代精液去哪儿的，填 false；不要用“没写体外射精 / 没写拔出”去倒推。对象在孕期时这一格一律填 false，cot 里写一句「孕期，精液止于阴道」：宫颈口被粘液栓封着，精液到不了子宫。',
        '- protection 只写你判出来的那个情境词。这一批涨几个点由系统按情境、阶段基础率、卵子质量与精子致孕力自己乘，你不要算、也不要在别处写一个百分点数。',
    ].join('\n'));
    // ★★ 2026-10-28（需求方定：成就只能记正式档）——
    //   给模型一份**能写进成就的名字**：正式档（轻档不进推演名单，也不许出现在这里）。
    //   只在成就开着时才拼，关掉就不花这份 token ✓
    const achNames = (() => {
        const out = [];
        for (const t of (Array.isArray(roster) ? roster : [])) {
            if (!t || isTargetLoose(t.key)) continue;
            const nm = t.isUser ? '{{user}}' : String(displayName(t) || t.key || '').trim();
            if (nm && !out.includes(nm)) out.push(nm);
        }
        return out;
    })();
    const achAboutTip = achOn() && achNames.length
        ? '这条成就是关于谁的：只能写这些名字里的一个：' + achNames.join('、')
        : '这条成就是关于谁的：玩家本人写 {{user}}，别的对象写追踪对象名单里的真名';
    // 「涩涩成就」同样是可选项（默认关）：
    //   关掉 ⇒ 契约里连这个字段都不出现，AI 不会去编，也不花输出 token ✓
    // ★★ 2026-10-24：成就以前嵌在**每个对象**里面，模型写在谁下面就记在谁头上
    //   ⇒ 现在提到**顶层一份**，每条自己写「关于谁」，插件按名字认人 ✓
    // ★★ 2026-10-28（需求方报：轻档角色也能出成就）：契约直接给可写的名字，
    //   名单外的（路人 / 场景 / 轻档）一律不许写成就 ✓
    out = out.replace('@@ACHIEVEMENTS_FIELD@@', achOn() ? [
        '  "achievements": [',
        '    { "about": "' + achAboutTip + '", "type": "普通 / 受精成功 / 着床完成 / 分娩", "name": "成就名字", "why": "因为什么触发", "quip": "那段吐槽" }',
        '  ],',
    ].join('\n') : '');
    // ★ 敏感带那格由插件维护 ⇒ 契约里换成"只报刺激"的一块（关掉就整块不发 ✓）
    //   ★★ 2026-10-16（`zones.stim` 里把每个部位都重报了一遍）——
    //     那一串会白花输出 token，**而且系统会把它当"本轮刺激"再累加一次 ⇒ 次数虚增** ✗
    //     ⇒ 在契约这一格上直接写明"只报这一轮新受到的刺激"（跟下面 sex_events 同一个写法 ✓）
    out = out.replace('@@ZONES_FIELD@@', isFieldOn('d9') ? [
        '      "zones": {',
        '        "stim": [ { "part": "部位名", "level": "轻度 或 中度 或 重度" } ]',
        '      },',
    ].join('\n') : '');
    // ★★ 尾部那句「d9 不在契约里、你只报下面的 zones.stim」原来**常驻** ⇒
    //   关掉 d9 字段那一轮，它让模型去报**上面根本没有的** zones.stim ✗
    //   ⇒ 跟着那一块一起走（开着才发）✓
    out = out.replace('\n@@ZONES_NOTE@@', isFieldOn('d9') ? '\n' + [
        '- d9（敏感带）也不在这个契约里：你只报下面的 zones.stim，累计刺激的累加与等级换算由系统做。',
        '  报哪些部位、部位名怎么叫，按 [身体敏感带记录] 模块，这里不重说；一条都没有就填空数组。',
    ].join('\n') : '');
    // ⚠️ 契约里不留注释：成就那条说明从 JSON 里搬到正文尾部 ✓
    out = out.replace('@@ACHIEVEMENTS_NOTE@@', achOn()
        // ★ 这两个数**由设置说了算** ——
        //   以前写死 8 / 20，而同一份提示里还有按设置渲染的结构句
        //   ⇒ 玩家改过上限后，同一条提示里会出现两个不同的数 ✗
        //   （出厂值一样时这两句逐字不变 ⇒ 老行为零影响 ✓）
        ? '关于 achievements 字段：\n- 这一轮有几件值得记的就写几条，最多 4 条；一件都没有就空数组 []。\n- 每条都写成 {"about": "' + achAboutTip + '", "type": "普通 / 受精成功 / 着床完成 / 分娩", "name": "名字，不超过 ' + achLenOf('name')
            + ' 个字", "why": "一句话说明因为什么触发（不超过 ' + achLenOf('why')
            + ' 字，只写推演数据里真有的事实）", "quip": "那段吐槽（写法见后面的成就吐槽规则）"}。\n- about 一定要写，而且要写这条成就真正说的那个人：这条成就是谁的就写谁，不要因为它是在写别人身体状态的时候想到的就归给别人。\n- 一条成就只写一条：同一件事不要在每个对象下面重复写一遍。\n- 成就只记上面列出的这些人：名单外的人、场景、路人、只在剧情里露过一面的名字，一律不写成就，哪怕那一幕很出彩；那些不归这里记。'
        : '');
    // ★ 2026-10-25（孕期 row1 开始写「处于孕早期 / 子宫内胚胎正常发育」）——
    //   把禁区顶到 row1 最前面：孕周、孕期阶段、胚胎/胎儿状态都不归它 ✓
    const anyPregnantForRow1 = (roster || []).some((t) => {
        try { return isPregnant(t); } catch { return false; }
    });
    if (anyPregnantForRow1) {
        out = out.replace('"row1": "状态条一：',
            '"row1": "【这一轮名单里有人在孕期：row1 还是只写体内生理状态（器官、腺体、内分泌、体温、体内的液体与量）；'
            + '不许写孕周、孕早期/中期/晚期这类阶段名，不写「处于孕早期」，也不写胚胎或胎儿的状态与发育；那些写进胎儿状态那一格。】状态条一：');
    }
    // ★★ 2026-10-24（残留还写鼓起，模型把“精液”换成“液体”绕开词禁）——
    //   没有可见的量时，**整段换成短版**：不给它任何“体内有量要写轮廓”的邀请，
    //   只在短版里写清禁令；怀孕的肚子照常按孕周写 ✓
    const noVisibleSperm = !(roster || []).some((t) => {
        try { return !!spermBellyLine(t?.key); } catch { return false; }
    });
    if (noVisibleSperm) {
        out = out.replace(/"row2": "[^"]*",/,
            '        "row2": "状态条二：只写体表可见的即时表现。【孕期：显怀以【上一轮状态】的「显怀」那一行为准（没有那一行时才按 [显怀] 模块判）；已经显怀时这一格第一句先写肚子（轮廓 / 衣料贴着的样子 / 动作时的变化），再写皮肤与痕迹；没到显怀就整段不提肚子。】这一轮没有可见的精液量：不要提精液 / 液体撑出的轮廓或鼓起，连「无因精液撑出的腹部轮廓」「没有鼓起」「尚未显怀」这类否定句也不许写；但怀孕显怀之后的肚子照常写。肚子只在显怀之后才写：显怀以【上一轮状态】的「显怀」那一行为准（没有那一行时才按 [显怀] 模块判）；【上一轮状态】里「怀孕状态」写着「孕早期」不算还没显怀，不许拿「孕早期」「腹胀」当理由把肚子省掉；到了该显怀的周数就必须写肚子（轮廓、衣料、动作时的变化都算），不许整段只写印记和皮肤；没到显怀的时候，肚子这个主题整段不出现。「身体痕迹」那一栏有内容时，只挑最显眼的 1 到 3 处写，部位与类型照抄那一栏，语气按「约剩几夜」定；不许写账上没有的部位或类型。非人形 / 卵生 / 虫族这类没有寻常肚子的对象，按它自己的载体写。",');
    } else {
        // 有可见量时：先把「这一轮 cleaned 就整段忽略旧量」顶到最前面。
        //   提示词里那栏「体内精液」是**清洗前**的量，模型会照那句现成描写抄 ✓
        out = out.replace('"row2": "状态条二：',
            '"row2": "【先看这一轮报的 cleaned：如果是 true，这一格整段不要提肚子、也不要提「体内精液」那一栏（那是清洗前的量）；连「没有鼓起」「无……轮廓」这类否定句都不许写，只写其它体表状态；怀孕显怀之后，怀孕的肚子照常写。】状态条二：');
    }
    // ★★ 2026-10-24（需求方：别让插件 API 乱判天赋）——
    //   d6 只在「要它写孩子」的那几轮才进契约：判出胎数那一轮（d6 还是「无」）、血脉遗传那一轮。
    //   其余轮**整行删掉 ＋ 末尾点名不要输出** ⇒ 它手里连这个键都没有，
    //   就不会顺手重写孩子的显性 / 隐性 / 天赋 / 强度（那几格是一胎只判一次的结果）✓
    const needD6 = (() => {
        try {
            return (roster || []).some((t) => {
                if (!isPregnant(t)) return false;
                try { if (heritageDue(t)) return true; } catch { /* 忽略 */ }
                const d6 = String(t?.profile?.d6 || '').trim();
                return !d6 || /^无/.test(d6);
            });
        } catch { return false; }
    })();
    const removed = [];
    for (const [key, line] of Object.entries(LINES)) {
        // ★★ d6 不参与"关掉就不问"——
        //   分娩落库（d6Before）与受精判定喂回都要读它，模型不报就等于
        //   拿不到孩子的性别 / 种族 / 遗传能力 ⇒ **静默丢孩子** ✗
        //   ⇒ 这一格的开关只影响"发不发主 API / 面板显不显示"，推演照旧记 ✓
        if (key === 'd6') continue;
        if (isFieldOn(key)) continue;
        if (!out.includes(line)) continue;
        out = out.replace(line + '\n', '');
        removed.push(key);
    }
    // ★ 身体痕迹那条**整个没进契约**时，也要在下面点名一次（不然模型会自己补一个形状 ✗）
    if (!traceAsk) removed.push('traces');
    // ★ d6 这一轮不判孩子 ⇒ 整行删掉，并单独点名（它不属于"玩家关掉了"那一类，说明要分开写 ✓）
    if (!needD6) {
        if (out.includes(LINES.d6)) out = out.replace(LINES.d6 + '\n', '');
        out += '\n【这一轮不要输出 d6】\n这一轮不判孩子：profile 里不要出现 d6 这个键，不要写孩子的种族、显性、隐性、天赋、强度，也不要复述已经定下的孩子内容。\n';
    }
    // ★★ 2026-10-26：显怀该写却没写，所以不再把这件事埋在 row2 那一长段里，
    //   模型对提示词末尾的"检查项"最敏感，而前面那段 row2 太长、容易被它读成"再说"。
    //   ⚠️ 只写"要写 / 不写"的判据，不替玩家判显怀（自定义与人外仍按各自种族的孕期折算 ✓）
    if (anyPregnantForRow1) {
        out += '\n【交付前对 row2 的硬性检查】\n'
            + '写完 profile 之后，为每个孕期对象单独过一遍，判断这一轮显不显怀：'
            + '先看【上一轮状态】里有没有「显怀」那一行，有就以它为准（那是系统按这一族在图鉴条目里的起点周数算的，不要自己按孕周和胎数另算）；'
            + '没有那一行时，才看「周期 · 怀孕状态」的孕周和「胎儿」那一行的胎数，按 [显怀] 模块的写法判。'
            + '已显怀的时候，row2 的第一句必须是肚子（轮廓、衣料贴着的样子、动作时的变化都算），不许只写皮肤、痕迹、衣着，也不许写「体表无明显变化」这种整段略过；'
            + '未显怀的时候，肚子这个主题整段不出现。这一条与上面任何关于 row2 的说法冲突时，以这一条为准。\n';
    }
    if (removed.length) {
        out += '\n【本次不需要输出的字段】\n' + removed.join('、')
            + '，这几项玩家已经关掉了，profile 里不要出现它们，也不要去算。'
            + '下面的规则正文如果点名要求填其中某一项，一律以这一句为准。\n';
    }
    // ★ row3「保留最近几次」由「近期性行为参数」那一格说了算 ——
    //   契约模板与 LINES 里那两处都写成 @@ROW3_KEEP@@，在这里一次替换（一个事实源 ✓）
    //   ⚠️ 必须在**删行循环之后**替换：那个循环靠 `out.includes(line)` 找行，
    //     提前把占位符换掉的话 LINES 里那份就再也匹配不上 ⇒ 字段开关静默失效 ✗
    // ⚠️⚠️ 契约模板里 row3 那行与 LINES.row3 必须**逐字一致**（差一个逗号就会
    //   匹配不上 ⇒ 「状态条三」这个字段开关**一直是不起作用的**：关掉它，契约照样问 ✗）。
    //   ⇒ 模板那行带逗号，末尾多出来的逗号由下面那条 `,\n(\s*)\}` 兜底清理 ✓
    out = out.replace(/@@ROW3_KEEP@@/g, String(recentSexKeep()));
    // ★★ 2026-11-18：newFaces 不再问「为什么值得报」——
    //   轻档现在就是"这一轮出现过、还不是正式档的人"的登记处，跟「提前建档」开关无关
    //   （需求方定的：轻档一直在）。开关只管**正式档什么时候建**，那件事走下面的自动追踪提示。
    //   原来那格 why 是为了在开关关着时把"只交代种族"的人筛掉，现在不筛了 ⇒ 整格删掉省 token ✓
    // 关节段后可能在最后一项留下逗号，修一下 JSON 示例的可读性
    out = out.replace(/,\n(\s*)\}/g, '\n$1}');
    // ★ 2026-10-26：人外那半句**按门控发** —— 没开人外扩展的人契约里不出现「人外」，
    //   省 token，也不会让模型对着普通人类玩家去提人外 ✓
    try {
        if (!isGateEnabled('xeno')) out = out.replace(/；孩子是人外[^。]*不套人类周数/g, '');
    } catch { /* 门控读不到就照旧发 */ }
    return out;
}


const ADAPTER = `【重要 · 执行方式适配】
下面的规则模块原本是写给「直接在聊天正文里输出面板」的 AI 的，
现在这个活儿由你来干，但你不需要输出任何面板文字。执行方式改为：
1. 凡是模块里要求「在 cot 中写清楚某行」的，改为把该内容写进对应对象的 "cot" 字段。
2. 凡是模块里要求「dN / rowN 里写什么」的，改为填进 profile 的对应字段。
3. 凡是模块里要求「输出 / 不输出生理监测」的，改为 period 字段填对象或 null。
4. 模块里的数值规则、判定阈值、互斥关系、锁定规则，全部照常严格执行。

【字段对照】
- 模块里说的「d1」~「d9」= JSON 里 profile 的 d1 ~ d9 字段
- 模块里说的「row1 / row2 / row3」= profile 的 row1 / row2 / row3 字段
- 模块里说的「cot」= JSON 里的 cot 字段
- 模块里说的「生理监测」= JSON 里的 period 字段（不需要时填 null）
- 模块里那批变量名也是同一批字段：Constitution_Factor（卵子质量）＝ d3、Pregnancy_Risk（累计受孕率）＝ d2、Impregnator_Identity（致孕方）＝ d4、Awareness_State / Impregnator_Awareness（意识状态）＝ d5、Child_Count / Child_Type / Child_Gender / Child_Development（孩子）＝ d6、Milk_Production（产奶量）＝ d7、Birth_Count（生产次数）＝ d8；Is_Pregnant / Ovulation_Day / Cycle_Length 就在 vars 里，名字一样。哪几格不在契约里、由谁维护，契约尾部【d1~d9 的写法】那一段逐条写着 ✓
- 其中 Is_Pregnant 由系统自己维护（着床完成时切 true、分娩或妊娠终止时切 false）：它每轮在【上一轮状态】的 vars 里给你，你只读，不要写它、也不要把它报回来。
- 其中 d4（致孕方）也由系统自己维护：受精成功时系统会掷定并锁定，结果每轮在【上一轮状态】里给你照抄；你不用写它、也不要把它报回来。
- 模块里说的「上一轮状态 / 上一轮面板」= 下面输入给你的【上一轮状态】

【关于「该对象」和对象名字，很重要】
模块原文里有一个 user 占位符，那是角色卡时代的叫法。到了这里：
- 对象级模块（标题带「对象：XXX」的）：里面的占位符已经换成了那个对象的名字，只针对 ta。
- 全局模块（标题不带对象名的）：里面的占位符已经换成了「该对象」。
  「该对象」= 追踪对象名单里的每一个对象。你要为名单里的每个人分别独立套用这套规则，
  各算各的，不要混用数值，也不要把 A 的状态写到 B 身上。
- 名单里的人不一定是玩家角色。谁在名单里，就按上面那样对 ta 推演，别默认 ta 是玩家。
- 名单里的 {{user}} 是一个占位符，指玩家本人，不是真名。返回 JSON 时，玩家那一项的名字
  也照写 {{user}}，不要改写成剧情里的真名；别的对象才写各自的真名。
  这样即使剧情里有人和玩家同名，也不会弄混。`;

// ---------------------------------------------------------------------------
// 组装提示词
// ---------------------------------------------------------------------------

function moduleBlock(title, text) {
    return `──────────\n【${title}】\n${text}\n`;
}

/**
 * 模块里的 {{user}} 怎么办？
 *
 * 模块最初是从世界书里抽出来的，通篇写 `{{user}}`。但插件是可以追踪多个对象的；
 * 追踪的对象不一定是玩家本人。直接把 `{{user}}` 丢给推演引擎，
 * 它会以为「这就是玩家」，非玩家对象就全乱了。
 *
 * 所以这里分两种处理：
 *   · 对象级模块（scope=target）：`{{user}}` 换成那个对象的名字，一一对应，最准
 *   · 全局模块（scope=global）  ：换成「该对象」，并在适配层说清楚
 *     「该对象 = 名单里的每一个对象，逐个独立推演」
 */
function localizeModuleText(text, targetName) {
    const who = targetName || '该对象';
    return String(text || '')
        .replace(/\{\{\s*user\s*\}\}/gi, who)
        .replace(/\{\{\s*char\s*\}\}/gi, who);
}

/** 收集发给推演引擎的模块（judge + both，受开关 + 自动门控约束） */
function collectJudgeModules(roster) {
    const out = [];
    // ★ 周期模式是**按人**的（一个世界观里"有月经怀孕"和"无月经怀孕"要能并存 ✓）
    //   ⇒ 含周期占位符的模块**按档各发一份**（最多两份），不是每人一份 ⇒ token 不会爆 ✓
    //   ⇒ 也不会给同一个人同时发两套（不会打架 ✓）
    //   （分档判据在下面各支里用 `roster.some(...)` 各自重算，别在别处另算一套 ✗）

    // ★ 人外口径：名单里有没有人外 ⇒ 决定 `@@IF_XENO@@` 走哪半边。
    //   这份模块是**全局模块、一次只发一份**，所以判据是"名单级"而不是逐人 ✓
    const hasXeno = roster.some(isXeno);

    for (const m of MODULES) {
        const role = moduleRole(m.id);
        if (role !== 'judge' && role !== 'both') continue;
        // 开关关掉、或门控条件不满足（比如没怀孕），就一个字都不发
        if (!moduleActive(m.id, roster)) continue;

        if (moduleScope(m.id) === 'global') {
            // 全局模块对所有对象都适用 —— 用「该对象」，不要留下字面的 {{user}}
            if (isCycleDependent(m.id)) {
                // ★★ 周期模式有**三**档
                //   （normal 有月经 / none 非月经 / amenorrhea 无月经），
                //   而"非月经"和"无月经"**共用同一套中性词**（isNeutralMode ✓）。
                //   ⇒ 这里必须按 isNeutralMode 判，不能再写死 normal / none 两档 ✗：
                //     名单里**全是无月经**时（只有男玩家一个人就是这种），
                //     两档一个都不匹配 ⇒ 整条模块一份都不发
                //     （含「生理周期模块」「精子与受精描写」「row1 / row2 规范」）✗
                const GROUPS = [];
                if (roster.some(t => periodModeOf(t.key) === 'normal')) GROUPS.push(['normal', '有月经的对象']);
                if (roster.some(t => periodModeOf(t.key) === 'none')) GROUPS.push(['none', '非月经的对象']);
                // ★★ 2026-10-16（无月经＝没有周期，默认也不能怀孕）——
                //   第三档**单独发一份**：以前它被并进"非月经"那一份，可两档要说的话不一样
                //   （非月经有周期、只是不流血；无月经没有周期 ⇒ 那几句得换一套说法 ✓）
                //   ⚠️ 这里必须写 'amenorrhea' 本身，别再用 isNeutralMode 把它并进去 ✗
                if (roster.some(t => periodModeOf(t.key) === 'amenorrhea')) GROUPS.push(['amenorrhea', '无月经的对象']);
                // ★★ **只有"有月经 / 非月经"两档都有人时**才合并成一份（括号里标另一档的叫法）✓
                //   ⚠️ 出现第三档（无月经）时**不许合并** —— 那不是换词，是整句不一样 ✗
                const onlyBleedPair = GROUPS.length === 2 && GROUPS.every(([md]) => md === 'normal' || md === 'none');
                if (onlyBleedPair) {
                    const text = localizeModuleText(moduleText(m.id, null, 'both', hasXeno), null);
                    if (text) out.push(moduleBlock(`${m.name} · 两档都有（括号里是另一档的叫法）`, text));
                } else {
                    for (const [mode, label] of GROUPS) {
                        const text = localizeModuleText(moduleText(m.id, null, mode, hasXeno), null);
                        if (text) out.push(moduleBlock(`${m.name} · ${label}`, text));
                    }
                }
            } else {
                const text = localizeModuleText(moduleText(m.id, null, null, hasXeno), null);
                if (text) out.push(moduleBlock(m.name, text));
            }
        } else {
            // ★★ **按"改没改过"决定发几份** ✓
            //   以前是每个对象各发一份 ✗（3 个对象 = 3 份一模一样的规则）⇒
            //   现在按**生效正文**分组：没人改过就只发一份共用，谁改过才单独多一份 ✓
            //   （判据/标题的算法两边共用，别在 judge 和 prompt 各写一套 ✗）
            for (const g of patchSendGroups(m.id, roster)) {
                // ★ 这一组只有一个人 ⇒ 正文里还能点他的名（以前的老写法 ✓）；
                //   多个人共用一份时只能写「该对象」（适配层解释过它指谁 ✓）
                const nm = g.targets.length === 1 ? judgeNameOf(g.targets[0]) : null;
                const text = localizeModuleText(g.text, nm);
                if (!text) continue;
                // ★ 周期模块：这一份是哪一档（和全局模块那支同一套说法 ✓）
                // ★ **中性那套词**（非月经 / 无月经）共用一份正文 ⇒ 标题也别写错档 ✗
                //   （`g.mode` 只是这一组第一个人的档，所以拿它判"是不是中性"而不是逐个比 ✗）
                const tier = isCycleDependent(m.id)
                    ? (g.mode === 'amenorrhea' ? '无月经的对象'
                        : (isNeutralMode(g.mode) ? '非月经的对象' : '有月经的对象')) : '';
                const suffix = patchGroupSuffix(g, judgeNameOf, tier);
                out.push(moduleBlock(patchBlockTitle(m.name, suffix), text));
            }
        }
    }
    // ★★ 2026-10-24（需求方：插件在给它瞎发放东西）——
    //   「怀孕判定模块」里常驻着两行档位区间：`天赋判定（D100）…` 与 `显性来源判定（D100）…`。
    //   它们只在**血脉遗传那一轮**才有用（玩家改概率、插件按它解析区间），
    //   常驻发出去等于每轮都在告诉它可以自己判天赋 ⇒ 它顺手就把孩子的三格重写一遍 ✗
    //   ⇒ 不判遗传的轮次，从**发出去的这一份副本**里剥掉这两行；
    //     存着的模块正文一个字不动（参数面板还要靠它解析区间 ✓）
    const anyHeritage = (() => {
        try { return roster.some((t) => isPregnant(t) && heritageDue(t)); } catch { return false; }
    })();
    let text = out.join('\n');
    if (!anyHeritage) {
        text = text
            .replace(/^天赋判定（D100）[^\n]*\n?/gm, '')
            .replace(/^显性来源判定（D100）[^\n]*\n?/gm, '');
    }
    return text;
}

/**
 * ★ 喂给推演引擎时，这个对象叫什么。
 *
 * 追踪对象要是和**玩家本人同名**，靠真名就分不出谁是谁 ✗
 *   ⇒ 解法：**本人一律用 `{{user}}` 这个占位符当身份** ✓
 *     （数据层本来就这么存的：本人那份的键是 `user`、存全局 ✓）
 *   ⇒ 所以名单、模块标题、上一轮状态里，**本人这一项统统写 `{{user}}`**，
 *     契约也要求引擎返回时照写 `{{user}}` ✓
 *   ⚠️ 只有本人那一份这样写；别的对象**照样用真名**（它们的模块文案也要换成真名 ✓）
 */
function judgeNameOf(t) {
    return t?.isUser ? '{{user}}' : displayName(t);
}

function rosterBlock(roster) {
    // ★ 周期模式按人（**三档**）—— 名单里**档位不统一**时才逐人标一句 ✓
    //   ⚠️ 说明用词：「无月经」只指**真的没有周期**那一档，别拿它指"非月经" ✗
    //     ⇒ 名单里那档叫「**非月经**」，「无月经」留给真的没有周期那一档 ✓
    const modes = new Set(roster.map(t => periodModeOf(t.key)));
    const mixedCycle = modes.size > 1;
    return roster.map((t, i) => {
        const nm = judgeNameOf(t);
        const who = t.isUser ? '（用户本人 / 主控角色）' : '';
        // ★ 把玩家在「角色基础信息」里填的能力一并告诉推演引擎 ✓
        //   （填「不能让别人怀孕」⇒ 不该被算进致孕方候选 ✓
        //     "不能怀孕" ⇒ 别给 ta 算受精那几套。⚠️ 2026-11-10 起**不再连带周期**：
        //     怀不上的人照样可能有月经，周期那半由下面那一档单独标 ✓）
        const caps = [];
        if (!canBePregnantPerson(t)) caps.push('不能怀孕');
        if (!canImpregnatePerson(t)) caps.push('不能让别人怀孕');
        // ★ 第四项：能不能跟非人类生 ✓
        if (!canBearXenoPerson(t)) caps.push('不能怀上人外');
        // ★ 周期模式的档（只在不同档混在一起时说 ✓）
        const mode3 = periodModeOf(t.key);
        // ★ 无月经那一档：**必须一直标**（不只是混档时）——
        //   它是"这个人根本没有生理周期"这个**事实**：不标的话推演照样会给他写经期和排卵 ✗
        //   （无月经就是没有阶段，总得给男玩家一个出路 ✓）
        if (mode3 === 'amenorrhea') caps.push('没有生理周期');
        else if (mixedCycle) caps.push(mode3 === 'none' ? '非月经' : '有月经');
        // ★ 第四条"设定"：这个人**关掉了身体痕迹追踪** ⇒ 别给 ta 报 traces ✓
        //   （那块开关在「补丁页 · 人物视图」上，规则卡在世界观视图 ✓）
        if (!traceOnOf(t.key)) caps.push('未开启身体痕迹追踪');
        // ★ 2026-11-06：大类那格退休（需求方定的：判定只看种族）⇒ 不再往契约里塞「人外大类」
        const cap = caps.length ? `（设定：${caps.join('；')}）` : '';
        return `${i + 1}. ${nm}${who}${cap}`;
    }).join('\n');
}

/**
 * 「本轮重判许可」块 —— 迟填设定的补救。
 *
 * 玩家一开始没勾「是不是人外 / 能不能怀孕」，推演就按人类规则判了一轮；
 *   等他后来补上设定，那些数**已经锁住了**（硬性要求 3：已锁定的结果必须沿用既有值）⇒
 *   光改设定不会让结论变回来 ✗。
 * ⇒ 这一段就是**一次性**对这几个对象放行硬性要求 3：允许它改判，
 *   并按现在的设定重新套正确的规则表（该用【本轮骰值】的照常用）✓。
 *
 * ⚠️ 它是**本轮参数**，不落盘（不进 state）——
 *   不进状态就不会被检查点回滚 / 快照带回来，也不会让下次自动推演又重判一遍 ✓。
 *
 * ⚠️ 它**只**放行"锁定的结论能不能改"，**不管骰子**：重判走的还是强制重算那条路，
 *   骰值该重摇的重摇（跟手动点「推演」一样）—— 想钉住骰值就用骰子面板那个锁 ✓。
 */
function rejudgeBlock(roster, rejudge) {
    const keys = Array.isArray(rejudge) ? rejudge.filter(Boolean) : [];
    if (!keys.length) return '';
    const hit = roster.filter(t => keys.includes(t.key));
    if (!hit.length) return '';

    // ⚠️ 每行自带一对词：`isXeno` 问的是"是不是人外" ⇒ 该回"是 / 不是"，
    //   不能跟别的一样一律用"能 / 不能" ✗（界面那一格用的是「是 / 不是」✓）
    const yesNo = (v) => (v === true ? '锁定：是' : (v === false ? '锁定：不是' : '未填'));
    const canCan = (v) => (v === true ? '锁定：能' : (v === false ? '锁定：不能' : '未填'));
    const lines = hit.map(t => {
        let lock = {};
        try { lock = bodyLockOf(t.key) || {}; } catch { /* 读不到就按未填算 */ }
        return `- ${judgeNameOf(t) || t.key}（是否为人外：${yesNo(lock.isXeno)}；`
            + `能不能怀孕：${canCan(lock.canBePregnant)}；能不能让别人怀孕：${canCan(lock.canImpregnate)}；`
            + `能不能怀上人外：${canCan(lock.canBearXeno)}）`;
    }).join('\n');

    return [
        '【本轮重判许可（只这一次）】',
        '玩家刚刚改过下面这些对象的底层设定，而之前的推演是在旧设定下做的，结论可能是错的：',
        lines,
        '',
        '对上面这几个对象，硬性要求 3 里那条「已经锁定的结果必须沿用既有值」这次不适用：',
        '允许你推翻之前按错误规则得出的结论（受精成功与否 / 着床日 / 胎数 / 同卵还是异卵 / 性别 / 种族 / 发育进度 / 致孕方身份），',
        '改按现在的设定重新套正确的规则表（该用【本轮骰值】的照常用），并在 cot 里写明「改判了什么、为什么」。',
        '跟这次设定改动无关的东西（时间推进、身体痕迹、敏感带这些）照旧沿用，不要借机重算。',
        '除上面列出的对象外，其余对象一律照旧遵守硬性要求 3，一个数都不要动。',
    ].join('\n');
}

/**
 * ★★ 把模型报的「剧情过了几天」归一成插件内部口径 —— **两处消费方必须共用它**。
 *
 * 消费方：① 「日期」那一段（推进剧情日期）② 「过夜 / 痕迹衰减」那一段。
 *   以前这两处各写一遍 Math.round + 夹子 ⇒ 报 0.5 天时会分家：
 *   日期按四舍五入往前走了 1 天，痕迹那边按 `>= 1` 判却是 false ⇒
 *   **日期动了、痕迹没消**（两处对同一件事给出不同结论 ✗）。
 * ⇒ 认不出（没填 / 空 / 写了中文那种非数字）= 0（当没报，两处一致）✓
 *
 * ★★ 上限：**只拦"模型报的数"**，上限值由设置里的「单轮最多认多少天」决定
 *   （出厂 1000 年、填 0 = 不限制，见 `spanCapDaysOf`）——
 *   玩家手填的补 / 退**不走这里**、也不设上限（那是玩家自己按的，不算笔误 ✓）。
 *   读不到设置 ⇒ **不夹**（宁可照它报的走，也别把玩家的长跨度悄悄砍掉）。
 */
export function normalizeDaysPassed(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    const span = Math.max(0, Math.round(n));
    let cap = null;
    try { cap = spanCapDaysOf(); } catch { cap = null; }
    return (cap === null) ? span : Math.min(cap, span);
}

/**
 * ★★ 解析引擎报的「这一轮时间怎么跳的」（契约里的 `time_jump`）。
 *
 * 为什么有它（时间要来回跳的怎么办）：**方向**和**身体有没有经历**
 *   这两件事都只有剧情知道 ⇒ 让引擎一句话说清，插件按它走；光靠"日期只能往前走"那条
 *   安全规则的话，剧情里的往回跳就只能让玩家每次手动点 ✗
 *
 * 取值（只认这几个词；**认不出 ⇒ 当"没跳"** ✓）：
 *   · 无 ⇒ 时间没动
 *   · 未来·经历 ⇒ 往未来跳、名单里的角色亲身经历了这段（过夜 / 真的过了几天 / 睡过去了）
 *   · 未来·没经历 ⇒ 往未来跳、但身体没经历（肉身穿越到未来 / 只有灵魂过去 / 被送到十年后）
 *   · 过去·没经历 ⇒ 往过去跳、身体没经历（穿越回过去）
 *   · 过去·经历 ⇒ 真倒流那类（回滚还没做 ⇒ 先按"只挪日历"处理 ✓）
 * ⚠️ 容错：中文写法五花八门（「未来 没经历」「过去·没经历」「往回」…）⇒ 按关键词判，别要求逐字 ✓
 */
export function parseTimeJump(v) {
    const t = String(v ?? '').trim();
    if (!t || t === 'null') return { dir: 'none', skipBody: false, only: [], raw: t };
    const backward = /过去|往回|倒流|回溯|回到/.test(t);
    const forward = /未来|往后|以后/.test(t);
    const skipBody = /没经历|没有经历|不经历|未经历|身体没/.test(t);
    // ★ 点名那几个（「未来·经历：甲、乙」）—— 引擎可以说清"只有这几个人跟这个说法一致" ✓
    const only = (() => {
        const m = t.match(/[：:]\s*(.+)$/);
        if (!m) return [];
        return String(m[1]).split(/[、,，／/|｜\s]+/).map((x) => x.trim()).filter(Boolean);
    })();
    // ★ **认不出方向 ⇒ 当"没跳"**（宁可一个字都不动，也别乱推时间 ✓）——
    //   所以"无"、"时间没动"、"随便写的"都落进这一支 ✓
    if (!backward && !forward) return { dir: 'none', skipBody: false, only: [], raw: t };
    return { dir: backward ? 'backward' : 'forward', skipBody, only, raw: t };
}

/**
 * ★★ 这一轮剧情日期该怎么动（2026-10-16 抽出来的**纯函数**，好上断言 ✓）。
 *
 * 四态：
 *   · 没报 / 报得不像日期 ⇒ `none`（一个字都不动 ✓）
 *   · 还没定过 ／ 报的比现在晚 ⇒ `set`（照它走 ✓）
 *   · 引擎**明确声明**了往回、而且退得动 ⇒ `back`（真倒流只由引擎声明 ✓）
 *   · 报的**只早一天**、这一轮**又没报跨度** ⇒ `heal`（按剧情把日期修回来 ✓）
 *
 * ⚠️ `heal` 为什么开得这么窄（面板时间跟着自己走）：
 *   插件没走快的时候，模型报的就是当前日期（差 0 天）⇒ 根本不进这一支 ✓；
 *   只有插件**真的多走了一天**才会命中 —— 而那一天几乎都来自"把同一天的时间快进
 *   报成了过了一夜"（契约那两句已收紧 ✓）。剧情里真写"回忆昨天"时也可能命中，
 *   但下一轮就自愈了（模型报回今天 ⇒ 又走 `set` 往前）✓
 *
 * @param {string} cur 现在记着的剧情日期（空 = 还没定过）
 * @param {string} reported 这一轮剧情报的日期
 * @param {number} days 这一轮报的跨度
 * @param {boolean} allowBack 引擎声明了往回吗
 * @param {boolean} canBack 退回去不会掉到历法第一天之前吗
 * @returns {{act:'none'|'set'|'back'|'heal', reported:string}}
 */
export function storyDateUpdate(cur, reported, days, allowBack = false, canBack = false) {
    const r = String(reported ?? '').trim();
    const out = { act: 'none', reported: r };
    if (!r || /^（/.test(r)) return out;
    if (!cur) { out.act = 'set'; return out; }
    const back = diffDays(cur, r);
    if (back === null) return out;
    if (back > 0) { out.act = 'set'; return out; }
    if (back < 0 && allowBack && canBack) { out.act = 'back'; return out; }
    if (back === -1 && !(Number(days) > 0) && !allowBack) { out.act = 'heal'; return out; }
    return out;
}

// ★ 导出给自测用（_tests/lactation.mjs 锁「模块关着就不发这一栏」✓）
/**
 * ★★ 2026-11-13：这个对象的**窗口日号 ＋ 这一族卵子存活几天**（喂给推演的那一行）。
 *
 * 为什么要有：全局的「生理周期模块」只发一份、发送时手里没有具体对象 ⇒ 里边的日号
 *   只能按默认那套渲染（28 天周期 / 第 14 天排卵 / 人类卵子 1 天），
 *   而狗这类族真正的窗口到第 21 天 ⇒ 提示词与判定说的是两回事 ✗
 *   ⇒ 模块正文改成"由系统按每个对象自己的那一族算好"，数字一律从这里按人喂 ✓
 *
 * 口径跟判定**同一个来源**（`windowLastDayOf` / `eggLifeRangeOf`）⇒ 不会再打架 ✓
 * @returns {{label:string, text:string}|null} 没周期 / 交配后排卵还没排卵 / 读不到 ⇒ null
 */
export function windowFactsOf(key) {
    try {
        const mode = periodModeOf(key);
        if (isNoCycleMode(mode)) return null;              // 无月经没有周期 ⇒ 没有窗口
        const bp = bodyCycleParamsOf(key) || {};
        const o = Math.round(Number(bp.ovu));
        const last = Math.round(Number(windowLastDayOf(key)));
        if (!Number.isFinite(o) || o <= 0 || !Number.isFinite(last)) return null;
        const er = (() => { try { return eggLifeRangeOf(key); } catch { return null; } })();
        const life = !er ? '' : (er.lo === er.hi ? `卵子存活 ${er.lo} 天` : `卵子存活 ${er.lo} 到 ${er.hi} 天`);
        // 名字跟着这个对象的周期模式走（月经档叫排卵窗口、中性档叫受孕窗口 ✓）
        const label = (termNameOf('ovulationWindow', mode) || '受孕窗口') + '日号';
        const text = `第${Math.max(1, o - 1)}到${last}天`
            + (life ? `，${life}` : '')
            + '，窗口过去之后的下一轮做受精判定';
        return { label, text };
    } catch { return null; }
}

export function prevStateBlock(roster) {
    const arr = roster.map(t => {
        const has = !!(t.profile || Object.keys(t.vars || {}).length);
        // 被「字段开关」关掉的字段，连上一轮状态里也不带 ——
        // 不然模型照样看得到它们，token 就白省了，还可能手贱去更新
        let profile = t.profile || null;
        if (profile) {
            const kept = {};
            for (const [k, v] of Object.entries(profile)) {
                // ★★ `cot`（推演过程）**不回喂**（2026-10-14 定的）——
                //   它是**一次性的草稿**，不是状态：事实类的（d1~d9 / row1~3 / 锁定 / 痕迹）
                //   插件每轮都喂了，cot 再喂一遍纯属重复；
                //   而"不可逆 / 只判一次"的那些插件自己都兜住了（受精只判一次、锁定不可逆、
                //   Is_Pregnant 插件切…）⇒ 引擎看不到上一轮的 cot 也翻不了案 ✓
                //   ⚠️ **只是不回喂**：它照样存进推演记录、面板上照样看得到 ✓（两件事别捆在一起 ✗）
                if (k === 'cot') continue;
                // ★★ row3（近期性行为）也不回喂——
                //   那一格现在由**插件记账**：AI 每轮只写最近这一条，以前那些它看不到 ⇒
                //   也就不会把旧写法原样抄回来 ✗（重推了还是旧写法就是抄回来的）
                if (k === 'row3') continue;
                // ★★ row1 也不回喂（2026-10-21）——
                //   模型会**照抄上一轮的 row1**（实测连续三轮一字不差），第一轮歪了就一路歪；
                //   这一格的内容规则住「精子与受精描写」模块里，事实住「体内现在有什么」，
                //   回喂旧句子只会让它挑最省事的那份 ✗
                if (k === 'row1') continue;
                // ★★ row2 也不回喂（2026-10-23 需求方定的：**只发数据、不发描述**）——
                //   体表那句该由「体内精液」栏（插件按档位给的那句）驱动；
                //   把旧 row2 原文喂回去，它会挑省事那份抄：
                //   实测「满」档连续两轮都写「微微发圆」，就是上一轮那句弱句原样抄回来的 ✗
                if (k === 'row2') continue;
                // ★★ calc（计算说明）也不回喂（2026-10-23）——
                //   它是"这一轮怎么算的"叙述，不是状态；事实都在 d1~d9 / 插件算的栏里。
                //   回喂旧 calc 的实测后果：模型原样照抄上一轮那句「已受精待着床…」
                //   ⇒ 面板上孕都切了、占卜台还写着待着床（重推也没变，就是抄的）✗
                //   ⚠️ **只是不回喂**：它照样存进记录、面板照旧显示 ✓
                if (k === 'calc') continue;
                // ★ d6 也不回喂（2026-10-24 需求方定的：胎儿那套每轮都发、每轮都写没必要）——
                //   孕周 / 胎数 / 性别 / 同卵都在插件手里，显性天赋是**定了就不再变**的东西；
                //   回喂旧 d6 只会让它照抄，还白吃一大段。面板与喂回由插件自己维护 ✓
                if (k === 'd6') continue;
                if (isFieldOn(k)) kept[k] = v;
            }
            profile = kept;
        }
        // 身体痕迹也从插件这边喂回去 —— AI 就不用再去翻"上一轮面板里写了哪些痕迹"了，
        // 那是整个 body_trace 模块里最容易漏的一步。
        let traces = '';
        try { traces = tracesForPrompt(t.key); } catch { /* 忽略 */ }
        // 有效累计只在"按精子存活"模式下给（别的模式 AI 自己算的就是对的，不用干预）
        // ★ 例外：这个对象本周期吃过**事后避孕药**时也要给 —— 折算（×0.2）是
        //   插件做的，别的模式下 AI 自己算的那个数不会含折算 ⇒ 不给它就等于让 AI 去替插件算账
        //   （判据：插件能计算的东西不要让 AI 代劳 ✓）
        let effectiveLine;
        const _hasPill = (() => { try { return listPills(t?.key).length > 0; } catch { return false; } })();
        if (settings().cycleSettleMode === 'sperm' || _hasPill) {
            try {
                // ⚠️ 这里是 `t`（roster 里那一个对象），**不是 `item`** ——
                //   `item` 只存在于下面结果循环里；写错名字会抛 ReferenceError，
                //   而紧邻的 catch 把它吞掉 ⇒ 「有效累计」永远发不出去、还一个字都不报 ✗
                // ★ 周期日走 `cycleDayNum` —— 契约不再问 `Time_Scale`，
                //   插件自己按剧情日期算的那个数就是**唯一来源** ✓
                const _now = cycleDayNum(t.key);
                effectiveLine = (_now === null) ? undefined
                    : (effectiveFertilityForPrompt(_now, t.key) || undefined);
            } catch { effectiveLine = undefined; }
        }
        // ★★ 日期那一块**只留世界时间**，周期定位**搬到每个对象自己那块**。
        //   为什么："剧情时间是整个世界共用的"只对**日期**成立，对"某人的上次月经"不成立 ⇒
        //   名单里两个能怀孕的对象会共用同一天、阶段完全同步 ✗
        //   ⚠️ 判定用的日期必须**按人**取，所以这里放在 t 这一层 ✓
        const cycleLine = (() => {
            try {
                const d = cycleDayNow(t.key);
                const csd = cycleStartDateOf(t.key);
                return {
                    // ★ 2026-11-07：滞育族这几个月周期性不算在走（别让模型看到 Day164 自己脑补）
                    现在是周期第几天: (diapauseWaitOf(t.key) ? '（滞育中，不算周期）' : (d === null ? '（未知）' : d)),
                    // 空 = 还没记录（**初始化不算上次经期** ✓）
                    上次月经日: csd || '（还没记录）',
                    // ★ 契约里「条件 B：距上次结算 > Cycle_Length 天」原来**没有数据源** ⇒
                    //   现在把这个对象上次结算的剧情日期喂回来（顺手算好"距今几天"，省得模型做日期减法）；
                    //   **没有记录就写「还没有结算过」**，不假造一个日期 ✓
                    //   （初始默认不要硬搞这个东西，就跟刚进入游戏里面的 1 级一样白板 ✓）
                    上次结算: (() => {
                        const d0 = String(t.lastSettleDate || '');
                        if (!d0) return '（还没有结算过）';
                        // ★ 连**原因**一起喂 ——
                        //   结算现在可能是插件自己触发的，AI 得知道"这一轮为什么结算了"，
                        //   才能在计算说明里写清过程（但不参与任何数值判断 ✓）
                        const rz = String(t.lastSettleReason || '');
                        try {
                            const back = diffDays(d0, currentDate());
                            const tail = rz ? `，原因：${rz}` : '';
                            return Number.isFinite(back) ? `${d0}（距今 ${back} 天${tail}）` : d0;
                        } catch { return d0; }
                    })(),
                    // ★ **经期第几天由插件算好给它** ——
                    //   周期日插件本来就在算，经期天数也有（生理期参数面板），
                    //   以前让 AI 自己拿周期日对着"取值范围 1 至经期天数"去算 ⇒ 多一步、也会算错
                    //   ⚠️ 只有"有月经"档 + 周期日落在经期区间内才给（其余情况这一格整个不出现 ✓）
                    经期第几天: (() => {
                        try {
                            if (periodModeOf(t.key) !== 'normal') return undefined;
                            const d = cycleDayNow(t.key);
                            const len = periodDaysOf(t.key);
                            if (d === null || !Number.isFinite(d) || !(d >= 1) || !(d <= len)) return undefined;
                            return `${d}（共 ${len} 天）`;
                        } catch { return undefined; }
                    })(),
                    // ★★ **怀孕状态（孕周 ＋ 着床后天数）** ——
                    //   正文里两处都让模型"照抄【上一轮状态】的这一项"，可以前提示里根本没有它 ✗
                    //   ⇒ 模型只能猜孕周，而「意识状态演化」那五档正是按孕周分的 ✓
                    //   现在由插件按周期日与着床完成日算好（跟主 API 摘要同口径）✓
                    //   没孕 / 算不出来 ⇒ 不发这一项（跟「经期第几天」一个写法 ✓）
                    怀孕状态: (() => {
                        try { return pregnancyStateForPrompt(t.key) || undefined; } catch { return undefined; }
                    })(),
                    // ★ 2026-10-24：档位只做参考，别拿它当事件报 ✓
                    察觉参考: (() => {
                        try { return awarenessReferenceForPrompt(t.key) || undefined; } catch { return undefined; }
                    })(),
                };
            } catch { return { 现在是周期第几天: '（读不到）', 上次月经日: '（读不到）' }; }
        })();
        // ★★ 2026-11-13：窗口日号也挂在每个对象这块（全局模块里不许写按人算的数字 ✓）
        //   ⚠️ 改的是刚算出来的那一份，不碰模块正文、也不影响别的栏
        try {
            const wf = windowFactsOf(t.key);
            if (wf) cycleLine[wf.label] = wf.text;
        } catch { /* 读不到就不发这一项，别拖垮别的栏 */ }
        return {
            name: judgeNameOf(t),
            initialized: has,
            // ★★ 2026-10-18：**一次性动作标记不回喂**（`cleaned` / `emergency_pill`）——
            //   它们是"这一轮做了什么"，不是状态。上一轮报了 cleaned:true，下一轮模型在
            //   【上一轮状态】里看到它，就原样抄回来 ⇒ 每轮都触发一次"清理"、精液量一路掉 ✗
            //   （明明没清洗但插画阶段掉了就是这么来的：模型抄了上一轮的 true）
            vars: (() => {
                const v = { ...(t.vars || {}) };
                delete v.cleaned;
                delete v.emergency_pill;
                return v;
            })(),
            profile,
            period: t.period || null,
            // 格式：部位｜类型｜程度 · 部位｜类型｜程度
            // ★ **身上没有痕迹时这一栏整个不发**（不要发「（无）」）
            //   省 token，也让"没有痕迹"和"读不到"不再混成一件事 ✓
            身体痕迹: traces || undefined,
            // 受精判定的结果（插件掷的）—— AI 靠它知道该写着床还是等新周期
            // ★ 按对象分账：喂回去的必须是"这个对象"的那次判定 ✓
            受精判定: (() => {
                try {
                    // ★ 胎数判出来之后，只把**前 N 条**喂回去：
                    //   判定那一轮是把 4 个胎位都掷好的，多出来的不能喂给它（免得它乱用）✓
                    const _kidsN = parseFetus(t.profile?.d6 || '').kids.length;
                    return judgmentForPrompt(t.key, _kidsN) || '（本周期还没有判定结果）';
                } catch { return '（读不到）'; }
            })(),
            // ★★ 胎儿摘要（2026-10-24 需求方定的）：只给 **胎数 / 同卵异卵 / 每胎性别 / 致孕方** ——
            //   d6 已经不回喂，这几项只能由插件算好直接喂；孕周在「周期 · 怀孕状态」那栏 ✓
            //   显性 / 隐性 / 天赋 / 强度一律不进提示词（写那一轮另带双方设定 ✓）
            胎儿: (() => {
                try { return fetusBriefText(t.key) || undefined; } catch { return undefined; }
            })(),
            // ★ 2026-10-24：只递两个事实——上次写过哪一档、上一轮结束时在哪一档。
            //   这一楼跳了多久只有插件 API 看得到，所以「这一楼是几周」由它自己算 ✓
            胎儿生长情况: (() => {
                try {
                    // ★ 第四批：条目里有按周的发育段 ⇒ 用条目那张表（并且把这一档该写的原句一起给它）
                    const dev = devStagesFor(t);
                    const g = fetusGrowthStageForPrompt(t.key, dev.length ? dev : null);
                    if (!g) return undefined;
                    const last = g.last ? `上次写过 ${g.last.from}-${g.last.to} 周` : '上次写过：还没写过';
                    const at = g.cur
                        ? `上一轮结束时 孕${g.week}周（${g.cur.from}-${g.cur.to} 周这一档）`
                        : `上一轮结束时 孕${g.week}周（还没到表里第一档）`;
                    const same = !!(g.last && g.cur && g.last.from === g.cur.from && g.last.to === g.cur.to);
                    const line = (() => {
                        if (!dev.length) return '';
                        const w = Number(g.week);
                        const hit = Number.isFinite(w) ? (dev.find((x) => w >= x.from && w <= x.to) || null) : null;
                        return hit ? ('｜这一档的句子：' + hit.desc) : '｜这一档条目里还没有句子';
                    })();
                    return `${last}｜${at}${line}`
                        + (same ? '｜同一档：这一轮不要输出 fetus_note（这一楼如果跳到别的档，按跳完的档写）' : '');
                } catch { return undefined; }
            })(),
            // ★ 2026-11-06：显怀的结论由插件给 ——
            //   条目给「这一族最早到最晚第几周」，这个人固定一个「第几周起」（体质，
            //   第一次随机定、之后不重掷，改数值里能改）；按这一轮孕周一比就知道到没到。
            //   模型只管照这个事实把肚子写出来，不用自己按孕期折算 ✓
            //   条目没写这一族 ⇒ 不给这一行（它照旧按 [显怀] 模块判，老行为不变 ✓）
            显怀: (() => {
                try {
                    // ★ 2026-11-13：明确「不能怀孕」就不发这一行（哪怕 Is_Pregnant 是旧值）
                    if (!canBePregnantPerson(t)) return undefined;
                    if (String(t?.vars?.Is_Pregnant ?? '').trim().toLowerCase() !== 'true') return undefined;
                    const w = readShowWeekOf(t.key);
                    if (!w) return undefined;
                    const week = pregWeeksOf(t.key);
                    if (!Number.isFinite(week)) return undefined;
                    return (week >= w.week ? '已显怀' : '未显怀')
                        + '（这一族最早 ' + w.lo + ' 周、最晚 ' + w.hi + ' 周；这个人第 ' + w.week + ' 周起，现在孕 ' + week + ' 周）';
                } catch { return undefined; }
            })(),
            // ★ 体内现在有没有受精卵（2026-10-21）——
            //   row1 的定义里只提了器官 / 腺体 / 精液量，模型不会自己把它写进去；
            //   这里直接把事实摆给它（三档互斥，不预告结果 ✓）
            //   没受精 / 已孕 / 已结算 ⇒ 空串（整栏不发 ✓）
            体内现在有什么: (() => {
                try { return implantEggForPrompt(t.key) || undefined; } catch { return undefined; }
            })(),
            // ★ 按精子存活模式时，把"有效累计"喂回去让 AI 照抄进 d2 ✓
            //   不然它写的是自己的历史总和，面板「当时累计」和 d2 会对不上 ✗
            有效累计: effectiveLine,
            // ★ 这个对象自己的周期定位（插件算好的，AI 照用就行 ✓）
            周期: cycleLine,
            // ★★ 2026-11-12（需求方点的 BUG）：契约里要 items「只能从【本轮可报的经期表现】里挑」，
            //   可这一行以前**只发给主 API** ⇒ 推演只能拿上一轮的常态去猜，
            //   经期第一天一条都看不到，报上来的名字对不上就落进非常态 ✗
            //   ⇒ 每人补一行。只在经期那几天发（跟主 API 那条月经状态同一个门控）⇒ 平时不占 token ✓
            //   ⚠️ 清单一条都没勾的人（典型是 NPC）⇒ 让它照正文真的写到的报，
            //     读侧会把它们记进常态（见 period-readout.js），不再塞进非常态 ✓
            可报表现: (() => {
                try {
                    if (!isMenstruating(t)) return undefined;
                    const names = periodPrefsOf(t.key).items.filter((x) => x && x.on).map((x) => x.name);
                    return names.length ? names.join('、') : '（还没勾任何一条，按正文真的写到的报）';
                } catch { return undefined; }
            })(),
            // ★★ 体内精液撑出来的外观——
            //   以前写不写、写多鼓，全看 AI 当天心情 ✗ ⇒ 现在按档位给这一档的尺子，
            //   它先在 cot 里判断程度、再按本轮场景自己组织句子写进 row1 / row2 ✓
            //   没量 / 关掉 / 这一档设成不写 ⇒ 整栏不发 ✓
            体内精液: (() => {
                try { return spermBellyLine(t.key) || undefined; } catch { return undefined; }
            })(),
            // ★ 两本账各自的档位（每一轮都发；残留直接标「基本无感」）——
            //   模型靠它判断 row1 能不能写胀 / 分量，不再顺着上一轮续写 ✓
            精液量: (() => {
                try { return spermLoadTiersForPrompt(t.key) || undefined; } catch { return undefined; }
            })(),
            // ★ 体内体征（激素 / 体温）：**只在阶段或孕期转折的那一轮才发**（2026-10-22）
            //   以前 row1 那张卡写着"另含腺体、体温、激素"，可输入里从来没有这三样
            //   ⇒ 模型只能写手上的精子与受精卵，那一格越写越瘦 ✓
            体内体征: (() => {
                try { return vitalsForPrompt(t.key) || undefined; } catch { return undefined; }
            })(),
            // ★ **距最近一次内射过了多久** ——
            //   以前提示词让 AI 自己去 row3 里推 ✗；现在插件拿账本算好（天数差是准的、
            //   同一天有钟点时小时差也是准的）⇒ 它直接照这个挑描写阶段 ✓
            //   没有批次 / 读不到 ⇒ 空串（这一栏整个不发，和「身体痕迹」一个写法 ✓）
            距最近一次内射: (() => {
                try { return inseminationElapsedForPrompt(t.key) || undefined; } catch { return undefined; }
            })(),
            // ★ **待受精精子那一栏**也由插件给 ——
            //   以前提示词让 AI 自己写「最后一次内射日期与精子存活窗口」✗
            //   （账本＋存活期插件都有；它去翻 row3 和 d2 标注只会写歪）
            //   没有批次 / 读不到 ⇒ 空串（整栏不发 ✓）
            待受精精子: (() => {
                try { return pendingSpermForPrompt(t.key) || undefined; } catch { return undefined; }
            })(),
            // ★ **泌乳阶段 ＋ 参考产奶量**也由插件算好 ——
            //   d7 那三样里只有"阶段与量"是算得出来的（状态描述与乳汁特征归剧情/设定 ✓）
            //   没生过 / 没日期 ⇒ 空串（整栏不发 ✓）
            // ★★ 2026-11-11（需求方报的：关了泌乳模块，推演照样收到这一栏）——
            //   这一栏以前只看"账本里有没有出生记录"，不理模块开关 ⇒
            //   泌乳系统 / 泌乳体质补丁关着、这个人又生过，推演照样拿到
            //   「产后第 N 天 · 参考产奶量」，等于规则关了、数据还在喂 ✗
            //   ⇒ 与主 API 那边（prompt.js 的 milkOn）同一个判据：两个开关有一个开着才发 ✓
            泌乳进度: (() => {
                try {
                    if (!isModuleOn('lactation_system') && !isModuleOn('lactation_patch')) return undefined;
                    const ref = lactationRefForPrompt(t.key);
                    if (!ref) return undefined;                     // 没生过 / 没日期 ⇒ 整栏不发 ✓
                    // ★★ 2026-11-08（需求方问的：鸽子、帝企鹅怎么算）——
                    //   这一族喂不喂奶、是哪种奶，只看图鉴条目「泌乳」那一格，**不看生育方式**
                    //   （卵生不等于没奶：鸭嘴兽卵生也产奶）✓
                    //   · 无 ⇒ 整栏不发，d7 填「无」
                    //   · 嗉囊乳这类 ⇒ 换成"喂雏"的说法：没有按天算的奶量，也不是乳腺
                    const k = readMilkOf(t.key).kind;
                    if (k === 'none') return undefined;
                    if (k === 'crop') return '喂雏方式：不是乳腺乳（嗉囊 / 食道里反刍出来喂雏），没有按天算的奶量';
                    return ref;
                } catch { return undefined; }
            })(),
            // ★ **产后恢复**也放这儿（2026-11-08）——
            //   跟泌乳进度同一个位置、同一个口径：只说事实，不说"所以现在该怎样" ✓
            //   不在恢复期 / 没生过 ⇒ 整栏不发 ✓
            产后恢复: (() => {
                try { return postpartumRecoveryForPrompt(t.key) || undefined; } catch { return undefined; }
            })(),
            // ★ **row3 里"内射 / 卵植入"那几笔的时间与人物**由插件给 ——
            //   账本里每条都有剧情日期 / 钟点 / 人物，而 row3 那一格
            //   以前全靠 AI 自己回想，日期容易写飘 ✗。
            //   ⚠️ **只喂数、不抢字段**：row3 是混合格（还有外射 / 口交 / 手交这类
            //   只有剧情知道的行为、以及"进行中"那种状态）⇒ 那一格仍归 AI 写，插件只给素材 ✓
            //   ⚠️ row3 这个字段被关掉时**整栏不发**（那一格都不发了，喂它纯属白花 token ✓）
            //   没有批次 / 读不到 ⇒ 空串（整栏不发 ✓）
            最近性行为记录: (() => {
                try {
                    if (!isFieldOn('row3')) return undefined;
                    return recentInsemForPrompt(t.key, recentSexKeep()) || undefined;
                } catch { return undefined; }
            })(),
        };
    });
    // ★ 日期这一块**只在最外层**（整个世界一个时间轴 ✓）
    return JSON.stringify({
        剧情日期: {
            当前日期: storyDateTimeNow() || '（还没有，从 1年01月01日 起算）',
            日期来源: dateMode() === 'story' ? '剧情明确给出' : '剧情没给，用虚拟日历',
        },
        targets: arr,
    }, null, 1);
}

/**
 * ★★ 剥掉"不该进推演"的整段标签 —— 面板残留 ＋ 模型写在正文里的思考块。
 *
 * 口径（2026-10-14）：送进推演之前，把**不该进去的整段标签**剥掉 —— 面板残留 ＋ 思考块 ✓
 *   · 酒馆的正则**管不到插件推演**（那是插件自己单独调的一条 API ✓）
 *   · 推理一般也不在正文里（酒馆放在消息的 `extra.reasoning`）⇒ 读不到 ✓
 *   · **但模型把思考直接写在正文里的那种会原样喂进去** ✗ ⇒ 这里把它剥掉 ✓
 *
 * 内置那几种：面板残留（status_profile / period_profile / bio_cot）＋ 常见的思考块标签 ✓
 * **自定义**：设置里可以再加（一行一个，见 `settings().stripTags`）✓
 */
// ⚠️ 这里的 `cot` 是**正文里的 `<cot>` 标签**（有些预设拿它装思考）——
//   跟契约里那个 `cot` 字段（推演过程，下面 `prevStateBlock` 会回喂的那一格）**不是一回事** ✗
const BUILTIN_STRIP_TAGS = ['status_profile', 'period_profile', 'thinking', 'reasoning', 'analysis', 'think', 'cot'];

/**
 * ★★ 「玩家填的一串标签」怎么切成标签名 —— **只有这一处**（界面那边也调它 ✓）。
 *
 * 为什么要单独抽出来：界面（设置 → 推演 →「喂给推演什么」那个胶囊输入框）和这里
 *   本来各写一份同样的正则，会各漂一份 ✗；而且以前**两边切法不一样** ——
 *   这里认分隔符、界面却把整串当一个名字 ⇒ 填 `summary、scratchpad` 会画出一颗
 *   `summaryscratchpad` 的怪胶囊 ✗（用户 2026-10-15 报的"添加不了"）。
 *
 * 切法：顿号 / 逗号 / 分号 / 斜杠 / 空格 / 换行都当分隔符（方便复制粘贴 ✓）
 * 清洗：全角字母数字与尖括号转半角、去掉两头可能带的那对括号、名字里不许留尖括号与空白
 *
 * ★★ **中文标签名照样能用**（2026-10-15 用户拿着玩家预设里的 `<人物栏>…</人物栏>` 问
 *   "为什么中文名无法添加"）—— 标签名的真·语法要求只有两条：
 *   ① 不能有尖括号和空白（那是标签语法本身）；② 至少得有一个"字 / 数字"。
 *   **不许再按"只收英文字母"卡人** ✗（中文、日文、俄文的标签在预设里很常见 ✓）
 *   名字会进正则 ⇒ 特殊符号由下面 `stripDraftTags()` 转义，这里只管形状 ✓
 */
export function sanitizeStripTag(x) {
    const name = String(x || '')
        // 全角字母数字与尖括号先转半角（不然 `＜thinking＞` 这种认不出来）
        .replace(/[Ａ-Ｚａ-ｚ０-９＿：－＜＞]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
        // 两头可能带的那对括号去掉（尖括号 / 方头括号 / 书名号 / 引号）——
        //   玩家是照 `<人物栏>`、`【思考】` 这种写法填的，他要的是**名字**，不是那对括号 ✓
        .replace(/^[<【「『［〔（(《"'《]+/, '').replace(/[>】」』］〕）)》"'》]+$/, '')
        // 名字里不许有尖括号和空白（它们属于标签语法本身）
        .replace(/[<>\s]+/g, '');
    // 至少要有一个"字 / 数字 / 下划线"：一串标点当标签名没有意义
    return /[\p{L}\p{N}_]/u.test(name) ? name : '';
}

/** 一段自由输入 ⇒ 标签名数组（切不出东西就是空数组 ✓） */
export function splitStripTags(raw) {
    return String(raw || '').split(/[\n,，、;；/\s]+/).map(sanitizeStripTag).filter(Boolean);
}

/** 要剥的标签名：内置 ＋ 玩家自定义（去重、去空 ✓ 读不到设置就只用内置的 ✓） */
export function stripTagNames() {
    const out = BUILTIN_STRIP_TAGS.slice();
    try {
        // ⚠️ 分隔符要跟界面那边**一模一样** ⇒ 现在两边就是同一个函数，不会漂 ✓
        for (const name of splitStripTags(settings().stripTags)) {
            if (!out.includes(name)) out.push(name);
        }
    } catch { /* 读不到就只用内置的 ✓ */ }
    return out;
}

/**
 * 「不剥的关键词」：整段里带这些词就不剥（网页注释 / 成对标签 / 变量更新块都算 ✓）。
 *
 * 用途：别的插件会往正文里写自己的标记（时间标之类），那些标记本来要被
 *   「剥前的标签」顺手带走 ⇒ 玩家填一个关键词就把整段保下来。
 * 口径：关键词看**整段**（标签名也算、不分大小写）⇒ 填 king 就同时盖住
 *   `king-start` / `king-end` 两种写法和 `<king_end>` 这种标签名 ✓
 * 边界：关键词前后不许紧贴别的字母数字（不然填 king 会连 thinking 一起保下来）✓
 * 保护优先于一切剥离（内置名单、自定义标签、变量块）✓
 */
function stripKeepKeywords() {
    try {
        return splitStripTags(settings().stripKeep).map((x) => x.toLowerCase());
    } catch { return []; }
}

/** 整段里有没有命中"不剥的关键词"（读不到设置就当没填 ✓）
 *
 * ★ 命中要求**前后不贴着别的字母数字**：不然填 king 会把 thinking 也保下来
 *   （这个坑 2026-11-29 就撞过一次）⇒ 加边界以后 king 照样能盖住 `king-end`
 *   （后面跟的是短横线），但不再误伤 thinking ✓
 *   中文关键词不受影响：中文不是 a-z0-9，贴着也照样算命中 ✓
 */
function hitKeepKeyword(text) {
    const t = String(text ?? '').toLowerCase();
    if (!t) return false;
    const glue = (ch) => /[a-z0-9]/.test(ch || '');
    for (const k of stripKeepKeywords()) {
        if (!k) continue;
        let i = t.indexOf(k);
        while (i >= 0) {
            const before = i > 0 ? t[i - 1] : '';
            const after = t[i + k.length] || '';
            if (!glue(before) && !glue(after)) return true;
            i = t.indexOf(k, i + 1);
        }
    }
    return false;
}

/**
 * ★★ 2026-11-01（需求方：变量这一块和插件对不上，要一个能兼容剥离的开关）——
 *   角色卡 / 预设常把"变量更新"整段写在正文里（给酒馆的变量系统吃），
 *   推演（插件 API）看到只会把它当成正文 ⇒ 开关打开时整段剥掉。
 *
 * 识别分两层（各家写法不统一，所以不写死某一种）：
 *   ① **标签名**带变量味儿的（variable / jsonpatch / setvar / state_update 这类）⇒ 整段剥
 *   ② 名字不认识，但**块里的内容**是一段变量补丁（写着 JSON 指针路径）⇒ 也剥
 *   ⚠️ 只剥"成对标签"包起来的整段；只有开头没有结尾的剥不了（跟上面同一道限制 ✓）
 *   ⚠️ 开关默认关（`settings().stripVarBlocks`）：有些卡把叙述也写在里面，剥不剥玩家定 ✓
 *   ⚠️ 这里**不写任何实例**：别人的角色卡内容不进代码、不进注释 ✓
 */
const VAR_BLOCK_NAME_RE = /variable|json[_ ]?patch|setvar|update_?state|state_?update/i;
const VAR_BLOCK_BODY_RE = /"path"\s*:\s*["']\//;

/** 开关是不是开着（读不到设置就当关 ✓） */
function stripVarBlocksOn() {
    try { return settings().stripVarBlocks === true; } catch { return false; }
}

/** 把变量更新块整段剥掉（开关关着 = 一个字都不动 ✓） */
export function stripVariableBlocks(text) {
    const t = String(text ?? '');
    if (!t || !stripVarBlocksOn()) return t;
    return t.replace(/<([^\s<>/]+)(?:\s[^>]*)?>([\s\S]*?)<\/\1\s*>/g,
        (whole, name, body) => {
            if (hitKeepKeyword(whole)) return whole;
            if (VAR_BLOCK_NAME_RE.test(name)) return '';
            if (VAR_BLOCK_BODY_RE.test(body)) return '';
            return whole;
        });
}

/** 把这些标签整段剥掉（只剥标签，别的文字一个字不动 ✓） */
export function stripDraftTags(text) {
    let t = String(text ?? '');
    if (!t) return '';
    // ★★ 变量更新块先剥（开关开着才动）—— 它可能把别的标签包在里面，
    //   先剥外层，里面那层就一起走了，不用再按标签名一条条对 ✓
    t = stripVariableBlocks(t);
    // ★★ **所有 HTML 注释**整段剥掉（2026-10-14 补）——
    //   以前只剥 `<!-- bio_cot -->` 那一种（那是本项目旧面板的残留写法）✗，
    //   可**很多预设的思考/元信息就是用注释写的**（`<!-- thinking … -->` 之类），
    //   漏掉就会被原样喂进推演 ⇒ 现在一律剥 ✓
    //   为什么可以放心全剥：注释在酒馆里**本来就不显示**，正文里它不承载任何可见内容 ✓
    //   例外：「不剥的关键词」命中的注释整段留着（别的插件的标记靠它保命 ✓）
    t = t.replace(/<!--[\s\S]*?-->/g, (whole) => (hitKeepKeyword(whole) ? whole : ''));
    for (const tag of stripTagNames()) {
        const esc = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        t = t.replace(new RegExp('<' + esc + '(?:\\s[^>]*)?>[\\s\\S]*?<\\/' + esc + '\\s*>', 'gi'),
            (whole) => (hitKeepKeyword(whole) ? whole : ''));
    }
    return t.trim();
}

/**
 * 「最近剧情正文」那一段。
 *
 * ★★ 口径：
 *   那个数字**永远只数角色楼**。以前不是这样 —— 关着开关时用户楼被整个跳过（不占数 ✓），
 *   开着开关时用户楼**却会挤掉角色楼的位置**（同一个数字在两档下含义不同 ✗，
 *   想多看到正文的人反而看少了）。用户信息也应该是系统层和用户层绑定一起发，
 *   而不是单独算 ✓
 *   ⇒ 现在：① 先挑最近 limit 条**角色楼**（用户楼在这里一律跳过、不占额度）；
 *          ② 打开「带上用户发言」时，再把这些角色楼**紧挨着的那条用户楼**一起附上
 *             （一问一答成对），外加比最后一条角色楼还新的用户楼（玩家刚发、AI 还没回的那种）；
 *             附带的用户楼**不占那个数字** ✓（填 3 就永远是 3 条角色楼）
 *
 * @param {number} limit  最近几**条角色楼**
 * @param {boolean} includeUser 要不要把用户楼一起带上（附带的，不占 limit）
 */
/**
 * ★★ 2026-10-23（需求方报：重推上一层用的是当前这一层的正文）——
 *   正文到底取哪几楼，抽成一个纯函数（可单测）：
 *   · 从 `endFloor` 往前取最近 `limit` 条**角色楼**（补推时 endFloor＝目标楼层）
 *   · `endFloor` 之后的楼**一律不取**（以前从聊天末尾取，补推 278 却把 280 的正文喂进去了 ✗）
 *   · 带上用户楼时：每条角色楼前面紧挨着的那条，外加最后一条角色楼之后、endFloor 之前的用户楼
 *   · 空楼层 / 被「不参与推演」排除的楼跳过
 * @param {Array} chat
 * @param {number} limit 最近几条角色楼
 * @param {boolean} includeUser
 * @param {number|null} endFloor 只看到这一楼为止（null = 聊天末尾）
 * @returns {number[]} 楼层下标（升序）
 */
export function pickTranscriptFloors(chat, limit, includeUser, endFloor = null) {
    if (!Array.isArray(chat) || !chat.length) return [];
    const n = Number(endFloor);
    const end = (endFloor === null || endFloor === undefined || endFloor === '' || !Number.isFinite(n))
        ? chat.length - 1
        : Math.max(0, Math.min(chat.length - 1, Math.round(n)));
    const hasText = (i) => typeof chat[i]?.mes === 'string' && !!chat[i].mes.trim();
    const picked = [];
    for (let i = end; i >= 0 && picked.length < limit; i--) {
        if (!hasText(i)) continue;
        if (isExcluded(i)) continue;
        if (chat[i].is_user) continue;
        picked.push(i);
    }
    const want = new Set(picked);
    if (includeUser) {
        if (picked.length) {
            // (a) 比最后一条角色楼还新的用户楼（玩家刚发、AI 还没回的那种）——不许超过 end ✓
            for (let i = picked[picked.length - 1] + 1; i <= end; i++) {
                if (isExcluded(i)) continue;
                if (hasText(i) && chat[i].is_user) want.add(i);
            }
            // (b) 每条角色楼**前面紧挨着**的那条用户楼（一问一答成对）
            for (const ai of picked) {
                const j = ai - 1;
                if (j < 0 || isExcluded(j)) continue;
                if (hasText(j) && chat[j].is_user) want.add(j);
            }
        } else {
            // 一条角色楼都没有（手动点推演、AI 还没回过）⇒ 至少把 end 之前的最后一条用户楼带上
            for (let i = end; i >= 0; i--) {
                if (isExcluded(i) || !hasText(i)) continue;
                if (chat[i].is_user) want.add(i);
                break;
            }
        }
    }
    return [...want].sort((a, b) => a - b);
}

/**
 * ★ 2026-10-23（着床成就一直不跳）—— 从正文里把能认出来的日期抓出来。
 *
 * 用途只有一个：在**发提示词之前**判断"这一楼正文的日期是不是已经到了/过了着床判定日"。
 * 认不出来就返回空数组（宁可不提醒，也别猜）；猜错也无害 —— 回包后还会按真掷结果筛。
 */
export function datesInText(txt) {
    const out = [];
    const s = String(txt || '');
    // ★★ 有 `date=…` 字段就只认它（记忆插件那类时间标记）——
    //   标在哪一行、排第几个都不影响，也不怕同一段里还写着旧事件日期 ✓
    //   字段格式按常见的几种都认：年月日 / 斜杠 / 点，分隔的空白先去掉 ✓
    const fieldRe = /\bdate\s*=\s*([0-9]{1,4}\s*[年/.\-]\s*[0-9]{1,2}\s*[月/.\-]\s*[0-9]{1,2}\s*日?)/gi;
    let fm;
    while ((fm = fieldRe.exec(s))) {
        try {
            const p = parseFictionDate(fm[1].replace(/\s+/g, ''));
            if (p) out.push(formatFictionDate(p));
        } catch { /* 认不出来就跳过 */ }
    }
    if (out.length) return out;
    // 没有时间字段 ⇒ 退回老口径：正文里最后出现的那个日期
    const re = /(\d{1,4})\s*[年/.\-]\s*(\d{1,2})\s*[月/.\-]\s*(\d{1,2})\s*日?/g;
    let m;
    while ((m = re.exec(s))) {
        const norm = `${m[1]}年${String(m[2]).padStart(2, '0')}月${String(m[3]).padStart(2, '0')}日`;
        try { if (!parseFictionDate(norm)) continue; } catch { continue; }
        out.push(norm);
    }
    return out;
}

function transcriptBlock(limit, includeUser, endFloor = null) {
    const chat = getChat();
    if (!chat.length) return '（当前聊天还没有正文）';
    const floors = pickTranscriptFloors(chat, limit, includeUser, endFloor);
    const out = [];
    for (const i of floors) {
        const m = chat[i];
        if (!m) continue;
        const isUser = !!m.is_user;
        let text = m.mes;
        // 把可能残留的面板文字、以及**模型写在正文里的思考块**剥掉（省 token 也避免干扰 ✓）
        //   要剥哪些标签见 `stripTagNames()` —— 内置那几种 ＋ **设置里玩家自己加的** ✓
        text = stripDraftTags(text);
        if (!text) continue;
        // 不截断正文：上限交给模型自己的上下文窗口，插件不去砍用户的内容。
        out.push({ role: isUser ? '用户' : (m.name || '角色'), text });
    }
    return out.map(p => `【${p.role}】\n${p.text}`).join('\n\n');
}

/**
 * ★ 2026-11-06（第五批）：在卵生那一段的区间里均匀掷一个天数（两端都能取到 ✓）。
 * 跟 `rollGestationDays` 的区别：这里允许 0（那一段空着 = 0 天），所以不能直接复用。
 */
function rollEggSpan(label, lo, hi) {
    const a = Math.max(0, Math.round(Number(lo) || 0));
    const b = Math.max(a, Math.round(Number(hi) || 0));
    if (b <= a) return { value: a, source: `${label}固定（${a} 天）` };
    const v = a + Math.floor(Math.random() * (b - a + 1));
    try {
        const used = (getLastUsage() || []).slice();
        used.push({ for: label + '天数', ref: `${label}专用掷（${a}~${b} 天，均匀）`, value: v, by: 'plugin' });
        recordUsage(used);
    } catch { /* 记不上不影响判定 */ }
    return { value: v, source: `${label}专用掷（${a}~${b} 天）` };
}

/**
 * ★★ 把每一胎的**预产期**定下来：
 *
 * 做法（跟「精子存活期」完全同一个套路 ✓）：
 *   ① 引擎只**照表报区间**（写进那个孩子的括号：`孕期：12-15 个月`；人类那种固定的写单值 ✓）
 *   ② **插件在区间里掷**一个天数（`rollGestationDays`）⇒ 记进推演明细，玩家能对账 ✓
 *   ③ 预产期 ＝ **从「上一次来月经那天」起算** ＋ 掷出来的天数（日期加减归插件 ✓）
 *      ⚠️ 不是"着床完成日 ＋ 孕期" —— 那会晚二十来天 ✗
 *      （本项目的孕周就是 LMP 口径，医学上的 280 天 / 40 周也是 ✓）
 *   ④ 定下来就**锁住**：以后不再掷（判据＝这个孩子已经有 reminder 了 ✓）
 *      ⚠️ 区间里"看起来有规律"别乱推 —— 各族的区间都不一样，照表抄 ✓
 *   ⑤ 人类那种「单值」**不掷**：直接用那个天数 ✓（人类很固定 ✓）
 * ⚠️ 拿不到区间 / 拿不到着床完成日 ⇒ **什么都不做**（源头不许自己编事实 ✓）
 */
export function ensureGestationDates() {
    // ★ 2026-11-06（第三批）：**孕期从图鉴条目读**（按孩子那一族），
    //   读不出条目才回到老口径：用 d6 里模型写的那格（人类漏写兜底 280 天 ✓）
    //   顺带把条目里的孕期写回 d6 那一格 —— 面板上看到的「孕期」才会跟着条目变 ✓
    for (const t of targetList()) {
        try {
            const f = parseFetus(t?.profile?.d6 || '');
            const kids = f.kids || [];
            if (!kids.length) continue;
            // ★★ 起算日 ＝ **上一次来月经那天**（LMP 口径 ✓）——
            //   本项目的**孕周**就是 LMP 口径（`derive.js` 拿周期日除 7 写「孕X周+Y天」✓），
            //   医学上那个 280 天 / 40 周也是 LMP 口径 ✓ ⇒ 预产期必须跟它们**同源**；
            //   拿"着床完成日"当起点会**晚二十来天** ✗
            if (!isPregnant(t)) continue;                       // 没孕 ⇒ 谈不上预产期 ✓
            // ★★ **别走 `cycleStartDateOf()` 那个"显示用"的守卫** ✗ ——
            //   那个函数会在"倒推出来的月经日早于历法第一天"时返回空（「初始化不算上次经期」
            //   那条**显示**规矩 ✓；初始化默认就是卵泡期第 1 天），拿它当预产期的前提就会
            //     **白白丢掉提醒** ✗。
            //   ⇒ 这里**直接从今天加**：预产期 ＝ 今天 ＋ (孕期天数 − 已经过去的周期日天数)
            //     等价于 (今天 − (周期日−1)) ＋ 孕期，但不经过那个可能为负的中间值 ✓✓
            //     （孕了 ⇒ 必然有周期日 ✓；真算不出的只剩"这个聊天还没有剧情日期"，
            //       而那种情况推演都没跑过、也不会有孕 ✓）
            let today = '';
            try { today = String(currentDate() || ''); } catch { today = ''; }
            if (!today) continue;                               // 还没有剧情日期 ⇒ 真没得算 ✓
            let dayNow = 0;
            try { dayNow = Number(cycleDayNum(t.key)) || 0; } catch { dayNow = 0; }
            // ★ 2026-11-07：**已经过去几天**改读 pregElapsedOf ——
            //   植入孕 / 滞育是从起点那天算，普通怀孕是周期日 − 1；
            //   原来这里固定拿周期日，植入孕的预产期会算早二十来天 ✗
            const elapsed = pregElapsedOf(t.key);
            const _impl = (() => { try { return !!implantDateOf(t.key); } catch { return false; } })();
            // ★ 无月经档没有周期日 ⇒ 用「判定那天」当起点：预产期 ＝ 判定日 ＋ 孕期
            const _noCycle = (() => { try { return periodModeOf(t.key) === 'amenorrhea'; } catch { return false; } })();
            let anchor = '';
            if (_noCycle && !_impl) {
                const jj = (() => { try { return getOvuJudgment(t.key); } catch { return null; } })();
                const dd = String(jj?.doneDate || '');
                const imp = Number(jj?.implantDays) || 0;
                anchor = dd ? (addDays(dd, -imp) || '') : '';
                if (!anchor) continue;                          // 算不出判定日 ⇒ 不假造 ✓
            } else if (elapsed === null) continue;                // 连起点都算不出 ⇒ 不假造 ✓
            else if (!_noCycle && !dayNow && !_impl) continue;    // 普通怀孕连周期日都没有 ⇒ 不假造 ✓
            const kidsNext = kids.map((k) => ({ ...k }));
            let wroteD6 = false;
            kids.forEach((k, i) => {
                const sub = '子' + (i + 1);
                // ★ 这一颗的孕期：条目（按孩子这一族）优先
                //   ⚠️ 孩子那一格没写种族 ⇒ **不拿母亲的条目去猜**（源头不许自己编事实 ✓）
                const race = String(k.race || '').trim();
                // ★ 2026-11-06（第五批）：卵生按**两段**读（体内孕育 ＋ 体外孵化）
                const egg = race ? readEggSpansOf(t.key, race) : null;
                const pr = race ? readPregDaysOf(t.key, race) : null;
                if (egg) {
                    if (egg.gestText && egg.gestText !== String(k.gest || '').trim()) {
                        kidsNext[i].gest = egg.gestText;
                        wroteD6 = true;
                    }
                } else if (pr && pr.text && pr.text !== String(k.gest || '').trim()) {
                    kidsNext[i].gest = pr.text;
                    wroteD6 = true;
                }
                const r = egg
                    ? { lo: egg.inLo + egg.outLo, hi: egg.inHi + egg.outHi }
                    : (pr ? { lo: pr.lo, hi: pr.hi } : parseGestDaysText(k.gest));
                // ★ 2026-11-06（第四批）：删掉「人类没填孕期按 280 天」那个兜底 ——
                //   人类那 280 天现在住在图鉴「人类」那条里（上面 pr 会读到它）；
                //   读不到就不定预产期，不在这儿写死任何一族的数 ✓
                if (!r) return;
                const loD = Math.round(Math.min(r.lo, r.hi));
                const hiD = Math.round(Math.max(r.lo, r.hi));
                // 已经定过（有提醒）⇒ 锁住，不再掷 ✓
                const cur = (() => {
                    try {
                        return listAlerts().find((a) => a && a.kind === 'due'
                            && String(a.target || '') === String(t.key || '') && String(a.sub || '') === sub) || null;
                    } catch { return null; }
                })();
                const who0 = displayName(t) || t.key;
                if (egg) {
                    // ---- 卵生：两段各自掷一次，定下来就锁住（改条目才校正）----
                    const totalOld = Math.round(Number(cur?.gestDays) || 0);
                    const sameMode = !!(cur && String(cur.eggMode || '') === egg.mode
                        && Number.isFinite(Number(cur.eggIn)) && Number.isFinite(Number(cur.eggOut)));
                    let inD = sameMode ? Math.max(0, Math.round(Number(cur.eggIn))) : null;
                    let outD = sameMode ? Math.max(0, Math.round(Number(cur.eggOut))) : null;
                    let why = sameMode ? '' : '首次';
                    const fixSpan = (v, lo, hi, label) => {
                        if (v !== null && lo === hi) return lo;
                        if (v !== null && v >= lo && v <= hi) return v;
                        why = why || (label + '区间改过');
                        return rollEggSpan(label, lo, hi).value;
                    };
                    inD = fixSpan(inD, egg.inLo, egg.inHi, '体内孕育');
                    outD = fixSpan(outD, egg.outLo, egg.outHi, '孵化');
                    const days = Math.max(0, Math.round(inD + outD));
                    if (!(days > 0)) return;
                    const eggFields = { eggMode: egg.mode, eggIn: inD, eggOut: outD, eggUnit: egg.unit };
                    const label = (egg.mode === 'in') ? '出生日' : '破壳日';
                    const mkNote = (d) => who0 + ' 的' + label + '（第 ' + (i + 1) + ' 胎）：' + d;
                    if (cur && totalOld === days && String(cur.date || '')) {
                        // 数字没变 ⇒ 不重掷、不动日期；只把卵生标记补上（老档第一次带上 ✓）
                        upsertAlert({
                            kind: 'due', target: t.key, sub, name: cur.name || who0, date: cur.date,
                            gestDays: days, ...eggFields, note: mkNote(cur.date),
                        });
                        return;
                    }
                    if (cur && totalOld > 0 && cur.date && days !== totalOld) {
                        const due = addDays(cur.date, days - totalOld);
                        if (due) {
                            upsertAlert({
                                kind: 'due', target: t.key, sub, name: cur.name || who0, date: due,
                                gestDays: days, ...eggFields, note: mkNote(due),
                            });
                            console.log('[Bodycord] 卵生那窝跟着条目改（' + who0 + ' 子' + (i + 1) + '）：'
                                + totalOld + ' → ' + days + ' 天 ⇒ ' + due + '（' + why + '）');
                        }
                        return;
                    }
                    const due = _noCycle ? addDays(anchor, days) : addDays(today, days - (dayNow - 1));
                    if (!due) return;
                    upsertAlert({
                        kind: 'due', target: t.key, sub, name: who0, date: due,
                        gestDays: days, ...eggFields, note: mkNote(due),
                    });
                    console.log('[Bodycord] 卵生那窝定下（' + who0 + ' 子' + (i + 1) + '）：孕期 '
                        + (egg.gestText || '') + ' ⇒ 体内 ' + inD + ' 天 ＋ 孵化 ' + outD + ' 天'
                        + (egg.mode === 'in' ? '（体内孵化，出生＝产卵日）' : '') + ' ⇒ ' + label + ' ' + due);
                    return;
                }
                // ★ 条目从卵生改回胎生 ⇒ 把提醒上的卵生标记摘掉（日期按下面的差值逻辑一起校正 ✓）
                if (cur && cur.eggMode) {
                    delete cur.eggMode; delete cur.eggIn; delete cur.eggOut; delete cur.eggUnit;
                }
                if (cur) {
                    // ★ 第三批：改条目要能看见效果 ⇒ 已经在区间里就保留原来那个数（不重掷），
                    //   只有"这一条改成固定值 / 区间已经容不下原值"才校正预产期 ✓
                    const oldDays = Math.round(Number(cur.gestDays) || 0);
                    let days = oldDays;
                    let why = '';
                    if (loD === hiD) {
                        if (oldDays && oldDays !== loD) { days = loD; why = '条目改成固定值'; }
                    } else if (oldDays && !(oldDays >= loD && oldDays <= hiD)) {
                        days = rollGestationDays(loD, hiD).value;
                        why = '条目改过区间';
                    }
                    if (days && oldDays && days !== oldDays && cur.date) {
                        const due = addDays(cur.date, days - oldDays);
                        if (due) {
                            upsertAlert({
                                kind: 'due', target: t.key, sub, name: cur.name || '',
                                date: due, gestDays: days,
                                note: (cur.name || '') + ' 的预产期（第 ' + (i + 1) + ' 胎）：' + due,
                            });
                            console.log('[Bodycord] 预产期跟着条目改（' + (displayName(t) || t.key) + ' 子' + (i + 1)
                                + '）：' + oldDays + ' → ' + days + ' 天 ⇒ ' + due + '（' + why + '）');
                        }
                    }
                    return;
                }
                let days = loD;
                let source = '固定值';
                if (hiD > loD) {
                    const roll = rollGestationDays(loD, hiD);
                    days = roll.value;
                    source = roll.source;
                }
                // 预产期 ＝ 今天 ＋ (孕期天数 − 已经过去的天数)
                //   `pregElapsedOf` 给的是 0 起算的「已经过了几天」（普通怀孕 = 周期日 − 1、
                //   植入 / 滞育 = 起点到今天）⇒ 两边一个口径 ✓
                const due = (_noCycle && anchor)
                    ? addDays(anchor, days)
                    : addDays(today, days - Number(elapsed || 0));
                if (!due) return;
                const who = displayName(t) || t.key;
                upsertAlert({
                    kind: 'due', target: t.key, sub, name: who, date: due,
                    // ★ 2026-10-26：把"孕期总天数"一起存 —— 预产期以后按它现算，
                    //   不靠一条存死的日期（时间一变就成好几年前 ✗）
                    gestDays: days,
                    note: who + ' 的预产期（第 ' + (i + 1) + ' 胎）：' + due,
                });
                console.log('[Bodycord] 预产期定下（' + who + '）：孕期 '
                    + (pr ? (pr.text + '（' + (pr.layer === 'person' ? '单独调' : pr.layer === 'entry' ? '这一条' : '人类那一条') + '）') : (k.gest || ''))
                    + ' ⇒ ' + days + ' 天 ⇒ ' + due + '（' + source + '）');
                if (hiD > loD) {
                    try {
                        const used = (getLastUsage() || []).slice();
                        used.push({ for: '孕期天数', ref: source, value: days, by: 'plugin' });
                        recordUsage(used);
                    } catch { /* 记不上不影响 */ }
                }
            });
            // ★ 条目里的孕期写回 d6（概述头由分组生成，只动预产期那几格 ✓）
            if (wroteD6) {
                try { writeFetusOf(t.key, f.head, kidsNext); } catch { /* 写不回不影响预产期 */ }
            }
            // ★ 影子比对：只报不拦（同一个差异只报一次 ✓）
            try { shadowLog(t.key); } catch { /* 忽略 */ }
        } catch (e) { console.warn('[Bodycord] 定预产期失败', e); }
    }
}

// ---------------------------------------------------------------------------
// ★ 第四批（2026-11-06）：发育段读图鉴
//   以前「生长情况」那句是模型照规则正文那张孕周表抄的；现在内容从条目读，
//   条目里有按周的发育段 ⇒ 由插件自己写进 d6 概述（同一档只留一句，切档才换）。
//   条目读不出（没写 / 写的是月）⇒ 一个字都不动，照旧让模型按规则正文写 ✓
// ---------------------------------------------------------------------------

/** 这个对象的发育段（按孩子的族优先，其次按本人绑的那条） */
function devStagesFor(t) {
    try {
        const key = String(t?.key || '');
        if (!key) return [];
        const kids = parseFetus(t.profile?.d6 || '').kids || [];
        return readDevStagesOf(key, String(kids[0]?.race || '')).stages || [];
    } catch { return []; }
}

/**
 * 按这一档把生长情况那句写进 d6 概述（幂等：同一档重复跑不会叠句 ✓）。
 * 先剥掉所有认得出的旧句（条目里的 ＋ 规则正文里的），再按当前孕周接一句。
 */
function syncFetusGrowthLine(t, stages) {
    if (!t || !t.key || !Array.isArray(stages) || !stages.length) return;
    try {
        const week = pregWeeksOf(t.key);
        if (!Number.isFinite(week)) return;
        const f = parseFetus(t.profile?.d6 || '');
        const known = [...stages.map((x) => x.desc), ...fetusDevAllLines(t.key).map((x) => x.desc)]
            .filter(Boolean);
        let head = String(f.head || '');
        for (const line of known) head = head.split(line).join('');
        head = head.replace(/\s*·\s*[。；;]+\s*(?=·|$)/g, ' · ')
            .replace(/(?:\s*·\s*){2,}/g, ' · ')
            .replace(/[\s，,、。；;·]+$/g, '')
            .trim();
        const hit = stages.find((x) => week >= x.from && week <= x.to) || null;
        const next = hit ? (head ? head + ' · ' + hit.desc : hit.desc) : head;
        if (next === String(f.head || '')) return;
        // ★ 2026-12-08：写回时概述头由分组生成（几胎 / 同卵），只换生长那一句 ✓
        renderFetusHeadOf(t.key, next);
    } catch { /* 写不上不影响别的 ✓ */ }
}

export function buildJudgeMessages(roster, pool, presetText = '', rejudge = [], wiText = '', knownEventsText = '', endFloor = null) {
    const s = settings();

    const sys = [
        '你是一个「生理与孕育状态推演引擎」。',
        '你的唯一职责：根据给定的规则模块与最近的剧情正文，推演出每个追踪对象的身体状态，并只以 JSON 形式返回。',
        '',
        '硬性要求：',
        '1. 只输出一个 JSON 对象。不要解释、不要 markdown 代码块、不要任何 JSON 以外的文字。',
        '2. 「追踪对象名单」里的每一个对象都必须在 targets 里出现一次，顺序与名单一致；name 与名单里的名字一致：玩家本人写 {{user}}，别的对象写各自的真名（名字后面括号里的说明不要抄）。',
        '3. 已经锁定的结果（受精成功与否、着床日、胎数、同卵还是异卵、性别、致孕方身份、累计受孕率锁定值）必须沿用输入状态里的既有值，绝对不得因为骰值变化而重新判定。',
        // ★ 规则是按"名单里有没有人满足条件"发的，
        //   所以名单里没处于该状态的对象也会看到那条规则 ⇒ 必须明说别去套它 ✓
        '3.1 带状态条件的规则（比如孕期、经期、体内还有精子），只对处于该状态的对象生效：名单里没处于该状态的对象，不要去套那条规则。',
        // ★ 世界书 / 角色描述里作者自己写明了种族 ⇒ 只说一句"以那里为准"，
        //   引擎第一轮就能按对的表判 ✓（不然"这个角色是不是人外"只能靠玩家手填、或等第二轮 ✓）
        '3.2 世界书设定或角色描述里如果写明了种族或身份（是不是人类、什么物种、有没有隐藏身份），以那里写的为准，按它套对应的规则表；都没写明，才按名单里的设定判断。',
        '4. 未加载（开关关闭）的模块，其对应字段填「未加载」或 null，不要凭空推演。',
        // ★ 名单里可能标着「未开启身体痕迹追踪」，
        //   那条模块也不会发给他，但契约里每一项都要 traces ⇒ 等于要它报一个不该有的东西 ✗
        '4.1 名单里标了「未开启身体痕迹追踪」的对象：traces 里的四项都填 null，不要报痕迹。',
        '5. 推演必须用真实生理学术语，但 profile 的 row1 / row2 / row3 是给玩家看的状态描述，要自然可读。',
        '6. 时间推进必须基于「最近剧情正文」里能看出来的时间信息；看不出来就沿用上一轮状态里的时间锚点并合理外推。',
        '6.1 时间（这条要严格遵守，别自己加戏）：',
        // ★★ **日期加减搬进插件**（不搬的话这五条等于在教模型自己算日期 ✗）
        //   为什么搬：契约原来写"过夜就 +1、三天后就 +3" ⇒ 日期加减是 AI 在做，
        //   公历它熟，换成"一年四个月""第三轮·孟春·初七"它必错 ⇒
        //   现在它只管**报事实**（剧情写了哪天 / 过了几天），推日期是插件的事 ✓
        //   ⚠️ 契约里不许出现 `**` / `——` / `//` / 「插件」二字（inject 测试盯着 ✓）
        '     · 时间要你来读懂，不是只看正文有没有印日期：先把这一楼里所有线索拼起来（时间栏、钟点、日期字样、「十小时后」「第二天早上」「三天后」「睡了一觉到天亮」这类说法、以及这一段里事件推进了多久），得出这一楼结束时是哪天。',
        '     · 能得出具体日期 ⇒ 填 Story_Date（照系统给的那种写法），Story_Days_Passed 填 0。一楼里有两个时间戳时，用这一楼结束时的那个。上一轮是 9 月 3 日夜里、这一楼写到第二天早上、正文写着 9 月 4 日 06:03，就报 9 月 4 日、天数 0。',
        '     · 看得出过了多久、但给不出具体日期 ⇒ Story_Date 留空，把天数填进 Story_Days_Passed：睡了一夜到天亮 = 1，「第二天」= 1，「三天后」= 3，「十小时后」跨过了午夜 = 1、没跨 = 0，同一天里从下午到傍晚 = 0。日期由系统往后推，你不要自己算日期。',
        '     · 「没有印具体日期」不等于「时间没动」：正文只写「十个小时后」「睡醒时天已经黑了」这种，也要照样按上面的规则报出天数，不许一律填 0。',
        '     · 整楼真的看不出任何时间变化 ⇒ Story_Date 留空、Story_Days_Passed 填 0。不许自己往前推，也不许跳到很久以后。',
        '     · 钟点（Story_Time）跟日期分开报：这一楼里出现了具体钟点（正文叙述、时间栏、界面上显示的时间都算），就必须照抄那个数字，不许四舍五入、不许自己补分钟；一楼里有好几个钟点就报这一楼结束时的那个。这一楼里没有具体钟点（只有「早上」「傍晚」这种模糊说法，或者压根没提），就按这一楼发生的事估一个合理的钟点填进来，不套固定表；一点线索都没有、估不出来就留空，不要拿上一轮那个钟点硬填。',
        '     · Cycle_Start_Date（上次来月经 / 上次周期开始是哪天）：只有剧情确实交代了才改；没交代就沿用输入里那个值；实在不知道就留空。',
        '',
        presetText ? '===== 来自酒馆预设的附加设定 =====\n' + presetText + '\n' : '',
        ADAPTER,
        '',
        buildContract(roster),
        '',
        '=== 规则模块 ===',
        '',
        collectJudgeModules(roster),
        // ★ 给推演读的世界书 —— 定案见 src/wi.js 顶上。
        //   放在规则模块后面：先讲规则，再给设定资料 ✓
        //   ⚠️ 一个字都不截（世界书都很大 ✓），没有就整段不出现 ✓
        wiText || '',
        // ★ 涩涩成就的两段（结构句 + 风格段）—— 开关关着时是空串 ⇒ 整段不出现 ✓
        //   结构句由代码固定、风格段玩家可改（见 settings.js 的 ACH_STRUCT / achStyle ✓）
        buildAchText(),
    ].filter(x => x !== '').join('\n');

    const usr = [
        '【追踪对象名单】',
        rosterBlock(roster) || '（空）',
        '',
        '【上一轮状态（推演起点，锁定值来源）】',
        prevStateBlock(roster),
        '',
        // ★ 2026-10-23：插件**发提示词前就已经确认**的事件（比如这一轮开头同步时切了孕）——
        //   直接写给它，让它在这一轮回包的 achievement 数组里各写一条 ✓
        knownEventsText || '',
        '',
        rejudgeBlock(roster, rejudge),
        '',
        '【本轮骰值】',
        poolPrompt(pool) || '（本轮无骰值）',
        '',
        (s.targetMode === 'auto' || s.targetMode === 'autoFemale')
            ? (() => {
                // ★ 2026-11-12：以前只说"可以在 targets 里加一条"，但没说不加会怎样，
                //   也没说 newFaces 只建轻档 ⇒ 模型把新角色写进 newFaces 就以为完事了 ✗
                //   现在把两条路的结果写清楚，并把名额已满的情况明说（不再静默排不进去）✓
                // ★ 同一天加的 autoFemale：条件仍然只写在提示词里，代码不验性别 ✓
                const unlimited = s.judge.noTargetLimit === true;
                const room = unlimited ? null : Math.max(0, (s.judge.maxTargets || 50) - roster.length);
                const roomTxt = unlimited ? '不限' : String(room);
                const female = s.targetMode === 'autoFemale';
                const who = female ? '新的女性角色' : '新的角色';
                const sexRule = female
                    ? '只报女性角色：女性、雌性、女性形态都算；男性、雄性和性别不明的人不要报。'
                    : '';
                // ★ 2026-11-18：「提前建档」开着 ⇒ 该类新角色不等身体事件、直接写进 targets 建正式档；
                //   只给 newFaces 的仍然只是登记名字（轻档、不进名单）✓
                const raceScan = (() => { try { return settings().raceScan === true; } catch { return false; } })();
                const earlyNote = raceScan
                    ? '「提前建档」开着：就算还没发生身体相关的事，上面这类新角色也照上面那样写进 targets 并写完整（不用等身体事件，名额同样算）。只写进 newFaces 的仍然只是登记名字。'
                    : '';
                return `【自动追踪提示】\n除了名单上的对象，如果最近正文里出现了${who}、而且这个人的身体状态值得建档追踪，就在 targets 里额外增加一条完整记录（vars、cot、profile 都要写，这一轮发生的身体事实也要写进去），本轮最多新增 ${roomTxt} 个。${sexRule}只把名字写进 newFaces 不会开始追踪：那一格只登记名字和种族，不进推演名单。${earlyNote}${(!unlimited && room === 0) ? '名额已经满了，这一轮不要新增。' : ''}没有这种角色就只输出名单上的对象。\n${s.autoHints ? '额外规则：' + s.autoHints : ''}`;
            })()
            : '',
        '【最近剧情正文（由旧到新）】',
        transcriptBlock(s.judge.historyDepth || 1, s.judge.includeUserMessages !== false, endFloor),
        '',
        '现在，只输出那个 JSON 对象。',
    ].filter(Boolean).join('\n');

    return [
        { role: 'system', content: sys },
        { role: 'user', content: usr },
    ];
}

// ---------------------------------------------------------------------------
// 执行
// ---------------------------------------------------------------------------

/**
 * 模块关掉时**不该动玩家的数据**。
 *
 * ⚠️⚠️ **关掉模块不等于清空数据**：把那一格写成 `未加载` 就是在**把数据清空** ✗
 *   （症状：敏感带加完之后，关闭聊天重新打开又没了）。
 *   原则：**哪怕关闭敏感带，已经有的数据也不要清空，
 *   它只是不发送数据也不记录了，但不代表需要被清空** ✓✓✓
 *
 * ⇒ 正解：**数据留在 `t.profile` 里一分不动** ✓，只是"不发送"。
 *   发送那一步早就有自己的开关了（见 prompt.js 的 vars.zones / vars.milk / …：
 *   它们都是 `zonesOn && isFieldOn('d9') && isLoaded(p.d9)` 三重判断 ⇒
 *   模块一关，那一行直接不出现 ✓，**不需要靠把数据写成哨兵值来实现"不发送"** ✗）。
 *
 * ⚠️ 但 `t.zonesSeed` 例外，它必须清：种子只是"还没被玩家改过时的初始填充"，
 *   模块关掉时留着它，下次打开模块会用旧种子盖掉玩家后来手改的内容 ✗
 *   （`d9Manual` 标记能挡住一半，但种子本身已经没有意义了 ⇒ 清掉最干净 ✓）。
 */
function applyModuleGates(t) {
    const p = t.profile;
    if (!p) return;

    // 敏感带模块关掉 ⇒ 只丢掉"种子"这个中间态，**d9 本身留着** ✓
    // ⚠️ 判据用 `zonesFeatureOn()`（总开关＝「身体敏感带记录」）——
    //   「自定义」只是跟着记录走的**选开里的选开**（玩家可以自己关掉）
    //   ⇒ 写成 `|| isModuleOn('zones_custom')` 会把"没开自定义"也算成开着、种子清不掉 ✗
    if (!zonesFeatureOn()) {
        delete t.zonesSeed;
    }

    // 其余几格同理：模块关掉只意味着"不发"，不意味着"清空" ✓
    //   （d5 意识状态 / d7 泌乳 / d6 胎儿 都保留玩家和 AI 写进去的值 ✓）

    // 经期面板是**派生显示**，不是玩家数据。
    // ★ 2026-11-11：「生理期系统」整条退场了（那几格改由插件按档位算）⇒
    //   判据只剩阶段名：阶段不在经期就清掉，别让旧的生理监测继续挂着 ✓
    //   （这个值同时是「经期门控」的判据，留着会让门控关不掉）
    if (!/月经期|经期/.test(String(p.phase || ''))) t.period = null;
}

/**
 * 玩家在「敏感带初始设定」里填的东西，要在面板上直接看得见。
 *
 * 这一段要同时对付三件事（少一件就会"填了不显示"）：
 *   1. 面板的敏感带那一页读的是「数据项九」里 `|` 后面的第二段，
 *      而序列化器必须写成带标签的形式
 *   2. 改完表格之后要有地方去重新生成面板文字（refreshRaw），
 *      不然 t.raw 一直是旧的
 *   3. 第一次填进去之后 d9 就不再是空的，于是「只在空的时候填」这个条件
 *      把后续的修改全挡掉了 —— 所以要用一个标记认出「这个 d9 是种子填的」，
 *      是的话每次都可以跟着表格更新；一旦推演引擎写过真实值，就不再覆盖
 */
function seedZones(t) {
    try {
        if (!zonesFeatureOn()) return;
        const spec = specFor('zones_custom');
        if (!spec) return;

        // ★ 玩家在「改数值」里手改过 d9 ⇒ **从此绝不再用种子覆盖它** ✗
        //   （症状：聊天内改敏感带数值保存无效、刷新又变回旧值 —— 就是这个：
        //    旧守卫是「d9 等于 zonesSeed 就允许覆盖」，而手改 d9 时**故意没更新
        //    zonesSeed** ⇒ 下一次推演一来，守卫误以为"这还是种子" ⇒ 把手改的值盖回去 ✗）
        if (t.d9Manual === true) return;

        const rows = readZoneRows(spec, t.key).filter(r => String(r.name || '').trim());
        if (!rows.length) return;

        const cur = String(t.profile?.d9 ?? '').trim();
        const lookedEmpty = !cur || cur === '未加载' || cur === '无' || cur === '-';
        const isOurSeed = !!t.zonesSeed && cur === String(t.zonesSeed).trim();

        // 只有「现在是空的」或者「现在这个值就是种子填的」两种情况下才写
        if (!lookedEmpty && !isOurSeed) return;

        const next = rows.map(r => {
            const name = String(r.name).trim();
            const lv = String(r.level ?? '').trim();
            const ct = String(r.count ?? '').trim();
            // ⚠️ 备注里的 · / ・ 一定要换成**不参与分隔**的字符 ——
            //   下面 join 用的就是 `·`，换成 `·` 自己等于没换（备注照样把条目劈开 ✗）
            //   `、；;` 也是历史格式的条目分隔符，别用 ⇒ 取全角斜杠 ✓
            const note = String(r.note ?? '').trim().replace(/[·・]/g, '／');
            const base = (lv !== '' || ct !== '') ? `${name} ${lv || '0'}级（累计刺激 ${ct || '0'}）` : name;
            // ★ 备注也要进 d9 —— 它写着「仅影响描写」，而 d9 才是送到主 API 的那份；
            //   以前只留在模块文案里（模块是 judge-only），正文压根看不到它。
            // 分隔符用「｜」（全角竖线），和 params.js 保持一致 ✓
            // 提示词里如果需要破折号，就换一个符号 —— 破折号容易增殖
            return note ? `${base}｜${note}` : base;
        }).join('·');

        t.profile.d9 = next;
        t.zonesSeed = next;
    } catch (e) {
        console.warn('[Bodycord] 写入敏感带初始设定失败', e);
    }
}

/**
 * 把结构化状态重新拼成面板文字。
 *
 * ⚠️⚠️ 默认**只重建"当前正在看的那个对象"** ✓（全量重建会让切角色卡顿）：
 *   以前每次都 `for (const t of targetList())` 把**所有**对象的
 *   `applyModuleGates + seedZones + buildStatusProfile` 跑一遍，再 `commit()`
 *   写一次存档 —— 对象一多，光是点一下名字切人就要几百毫秒到几秒 ✗。
 *   而"切对象"根本不需要重算别人的面板文字（别人的都没变 ✓）。
 *
 * ⇒ 需要全量重建的时机（都显式传 `{ force: true }`）：切聊天 / 改设置 / 改补丁 /
 *   改字段开关 / 推演完 / 导入导出 —— 那些地方确实会影响所有对象 ✓。
 */
/**
 * ★ 「次要描述」这一行由插件拼成三段：`当前时间 ｜ 当前防护 ｜ 近期风险`。
 *
 * 三段各归谁（同一条判据：插件算得出来的，别让 AI 去算）：
 *   · 当前时间：插件手上有（剧情日期 ＋ 钟点，`storyDateTimeNow()`）✓
 *   · 当前防护：**归 AI** —— 套破没破、吃没吃药只有剧情知道 ✓
 *   · 近期风险：**归插件**（A8）—— 内射账本上谁 / 哪天 / 哪一轮插件全都有，
 *     让 AI 去回想日期反而容易写飘 ⇒ 见 `store.js` 的 `recentRiskForPrompt()` ✓
 *
 * ⚠️ 三条边界：
 *   ① 某一段读不出来 ⇒ **那一段照原样留着**（老存档里 AI 写过的东西不能丢 ✗）；
 *      三段都拼不出来 ⇒ 整行原样返回 ✓
 *   ② 老存档与预览样例里的「当前时间：…」不重复加一遍：时间取插件算的那个，
 *      插件给不出时才退回原文里那半 ✓
 *   ③ 只影响拼给面板的那份（`t.raw`），**档案里存的 `minor` 一个字不动** ✓
 */
function minorWithNow(minor, key) {
    const t = String(minor || '').trim();
    if (!t) return t;
    // ⚠️ 值的边界一律取到"下一个标签"为止 —— 老写法用 ` / ` 当分隔符，
    //   而斜杠也可能是日期写法的一部分 ⇒ 不能拿斜杠当切点 ✗
    const grab = (label) => {
        const re = new RegExp(label + '[：:]\\s*([\\s\\S]*?)(?=\\s*(?:当前时间|当前防护|近期风险)[：:]|$)');
        const m = t.match(re);
        const v = m ? m[1].trim().replace(/[｜|/\s]+$/, '').trim() : '';
        return (v === '—' || v === '-') ? '' : v;
    };
    const guard = grab('当前防护');
    const oldRisk = grab('近期风险');
    let now = '';
    try { now = storyDateTimeNow(); } catch { now = ''; }
    if (!now) now = grab('当前时间');
    // ⚠️ 模型只写了值、没带任何标签时（老口径），整段就当防护那半 —— 别把它吞掉 ✓
    const bare = (!guard && !oldRisk && !/^当前时间/.test(t)) ? t : '';
    // 近期风险那半**优先用插件算的**；插件给不出才退回原文里那半 ✓
    let risk = '';
    try { risk = recentRiskForPrompt(key) || ''; } catch { risk = ''; }
    if (!risk) risk = oldRisk;
    const bits = [];
    if (now) bits.push(`当前时间：${now}`);
    const guardTxt = guard || bare;
    if (guardTxt) bits.push(`当前防护：${guardTxt}`);
    if (risk) bits.push(`近期风险：${risk}`);
    return bits.length ? bits.join(' ｜ ') : t;
}

export function refreshRaw(opts = {}) {
    const force = opts.force === true;
    // ★ 2026-10-28：打开面板 / 每次刷新时顺手修一次「晚一轮」的旧快照（幂等，只跑一次 ✓）
    try { repairStaleSnapshotD5(); } catch { /* 修不上不影响刷新 */ }
    // ★★ 轻档不拼面板文字（轻档不应该显示在这里）——
    //   轻档身上没有任何身体记录 ⇒ 以前照样给它填一份空档案占位文字，
    //   而 `pushSnapshot()` 会把所有人的 raw 一起存进快照 ⇒ 楼层面板里冒出
    //   一块只有「尚未推演 / 等待第一次状态推演」的空块 ✗
    //   ⇒ 源头就不给它拼（升格成正式档之后自然回到这条路上 ✓）
    const list = targetList().filter((t) => !isTargetLoose(t.key));
    // ★ 这一轮名单（判"这个对象还要不要算 / 要不要显示"用同一个来源 ✓）
    const rosterKeys = new Set((() => {
        try { return trackingRoster().map((x) => String(x.key)); } catch { return []; }
    })());
    let only;
    if (force) {
        only = list;
    } else {
        const s = state();
        const activeKey = s.active;
        // ★ 除了"当前正在看的那个"，**还要带上"raw 还是空的"对象** ✓ ——
        //   新建的对象就是这种情况（`createTarget` 不给 raw）⇒ 不重建的话，
        //   它在切换条里点开是空白 ✗（inject 套件里那条断言正是抓这个的 ✓）。
        //   这样新对象是**懒加载**的：谁需要谁被建，而不是每次全量 ✗。
        only = list.filter((t) => t.key === activeKey || !t.raw);
    }
    for (const t of only) {
        // ★★ 2026-11-03（需求方报：关了追踪本人之后面板还显示排卵期）——
        //   面板显示的是"当前查看的那个对象"的档案，跟它在不在推演名单里无关
        //   ⇒ 正在看的这个人要是不在名单里，就**别再摆那份旧数据**，明说"不在追踪名单" ✓
        //   ⚠️ **只换正在看的这个**（别的对象的 raw 留着 —— 它们不在屏幕上，
        //      而且换过去的那一刻会再走一遍这里 ✓）
        //   ⚠️ 只换面板文字（`t.raw`）；档案里的阶段 / 周期日一个字不动 ——
        //      加回名单后照旧按真实数据重算 ✓
        if (!rosterKeys.has(String(t.key)) && String(t.key) === String(state().active)) {
            t.raw = buildUntrackedProfile(displayName(t) || t.key, isPregnant(t));
            continue;
        }
        if (!t.profile) t.profile = emptyProfile(false);
        applyModuleGates(t);
        seedZones(t);
        // ★★ 显示前自愈一次（2026-10-20）：阶段名 / 进度 / 基础率 / d2 / 计算说明
        //   —— 日期动过、或者上一轮模型把整句照抄过来时，面板会停在旧阶段
        //   （进度写着排卵期、计算说明还写卵泡期 ✗）
        //   ⇒ 打开面板 / 刷新时按现在的剧情日期重算一遍，不用重跑推演也能看到正确文字 ✓
        try { refreshCycleFieldsOf(t.key); } catch { /* 忽略 */ }
        // d2 只换叫法、不重算数值（数值那条路依旧只走推演；重算会连带把门控弄变 ✗）
        try {
            const d2 = String(t.profile.d2 || '');
            const fixedD2 = fixCycleTermText(t.key, d2);
            if (fixedD2) t.profile.d2 = fixedD2;
        } catch { /* 忽略 */ }
        // ★ 已经有判定结果 ⇒ d2/d4 按判定重算一次（刷新面板就自愈，不用等下一轮）——
        //   只在这时有判定才做：没有判定时不动，免得把门控/手改值搅了 ✓
        try {
            const j = getOvuJudgment(t.key);
            if (j) {
                if (!isProfileFieldFixed(t.key, 'd2')) {
                    const d2 = fertilityRateTextOf(t.key);
                    if (d2) t.profile.d2 = d2;
                }
                if (!isProfileFieldFixed(t.key, 'd4')) {
                    const d4 = impregnatorTextOf(t.key);
                    if (d4) t.profile.d4 = d4;
                }
                // ★ 顺手修一次「中招」标记：旧版按名字批量标，会留下多条 / 前液也标；
                //   这里按当前判定重算，失败会全清、成功只留一条（幂等 ✓）
                try {
                    const ovu = Number(bodyCycleParamsOf(t.key)?.ovu) || 14;
                    const wl = (() => { try { return windowLastDayOf(t.key); } catch { return null; } })();
                    markConceivedInsems(t.key, Number.isFinite(Number(wl)) ? Number(wl) : ovu + 1);
                } catch { /* 修不上不影响显示 */ }
                // ★ row1 少了这颗受精卵 ⇒ 补在最前面（模型会照抄上一轮的 row1，歪了就一路歪）
                try { patchRow1ForEgg(t.key); } catch { /* 补不上不影响显示 */ }
            }
        } catch { /* 忽略 */ }
        try {
            const calc = String(t.profile.calc || '');
            // 模型那句「本轮无新增性行为」= 静默轮 ⇒ 整句由插件重写；
            // 有事件的轮次只校正开头那句阶段名 / 基础率与窗口叫法 ✓
            const quiet = /本轮无新增性行为/.test(calc) ? quietCalcTextOf(t.key, { sex_events: [] }) : '';
            const fixed = quiet || fixCalcLeadPhase(t.key);
            if (fixed) t.profile.calc = fixed;
        } catch { /* 忽略 */ }
        const nm = displayName(t) || t.key;
        // ★ 拼面板文字之前把「当前时间」「近期风险」两半补上（只影响拼出来的这份，不改档案里的值 ✓）
        //   「近期风险」那句里本人仍按身份锚 `{{user}}` 存着 ⇒ 这里统一换成真人设名 ✓
        const profileForText = panelProfileForText({ ...t.profile, minor: minorWithNow(t.profile.minor, t.key) });
        t.raw = buildStatusProfile(nm, profileForText, t.period, { isPregnant: isPregnant(t) });
    }
    commit();
}

/**
 * 这次推演的快照该记在**哪一楼**。
 *
 * ★ 2026-10-16（既然重推历史楼层，就别限制）——
 *   重推允许在"最后一楼还是玩家发言"时跑 ⇒ 那就**绝不能**把快照记在玩家那条发言上 ✗
 *   （症状就是我们一直在防的"用户层冒出个本楼状态"）
 *   ⇒ 落点改成「**最后一个有正文的系统层**」✓
 *   ⚠️ 正常情况（最后一楼就是正文）返回值跟以前一模一样 ⇒ 行为不变 ✓
 */
function safeLastMessageIndex() {
    try {
        const chat = getChat();
        for (let i = chat.length - 1; i >= 0; i--) {
            const m = chat[i];
            if (!m || String(m.mes || '').trim() === '') continue;   // 空楼层不参与
            if (m.is_user) continue;                                 // 玩家自己的发言不算正文
            return i;
        }
        return -1;
    } catch { return -1; }
}

/**
 * 最新那一楼是不是**正文**（说的「系统层」）。
 *
 * ★ **没有系统层的时候应该禁止推演** ——
 *   层级口径：酒馆只有两层，**用户层**（玩家自己发的）和**系统层**（就是正文）。
 *   推演要读的是**正文**；最新那楼是用户层（AI 还没回）时，没有正文可读 ⇒ 禁止推演 ✓
 *
 * 判据：从最后一楼往前找**第一楼有字的**（空楼层不参与判断），看它是不是用户层。
 *   · 最后一楼是用户层 ⇒ false（禁止推演）
 *   · 最后一楼是正文 ⇒ true
 *   · 整个聊天一句话都没有 ⇒ false（也没有正文，同样禁止）
 */
export function hasSystemFloor() {
    try {
        const chat = getChat();
        for (let i = chat.length - 1; i >= 0; i--) {
            const m = chat[i];
            if (m && typeof m.mes === 'string' && m.mes.trim()) return !m.is_user;
        }
        return false;
    } catch { return false; }
}

/**
 * 最后一楼的正文（= 当前那条候选回复的文字）。
 * 拿它算指纹：一层 5 条候选 = 5 份记录，靠指纹认"是哪一条" ✓
 */
function lastMessageText(idx = null) {
    try {
        const chat = getChat();
        const i = (idx === null) ? chat.length - 1 : idx;
        const last = chat?.[i];
        return String(last?.mes ?? '');
    } catch { return ''; }
}

/**
 * 指定楼层的候选编号（默认最后一楼；补推时传那一楼的序号 ✓）。
 * 一层可以有多个候选（左右箭头切），面板要能说清"现在显示的是当初那个候选" ✓
 * 拿不到 / 老聊天没有这个字段 ⇒ 返回 null（不写进快照，界面上就不提这一茬 ✓）
 */
function currentSwipeId(idx = null) {
    try {
        const chat = getChat();
        const i = (idx === null) ? chat.length - 1 : idx;
        const last = chat?.[i];
        return (last && typeof last.swipe_id === 'number') ? last.swipe_id : null;
    } catch { return null; }
}

/**
 * ★ 切候选时用：这一条候选有记录吗？有就直接恢复（**不发任何请求**）✓
 * 有备选回复的情况下，这几条候选的记录都应该存着，而不是每次都重新生成 ✓
 * @returns {{ok:boolean, floor?:number, cached?:boolean}}
 */
export function restoreCachedCandidate() {
    try {
        const floor = safeLastMessageIndex();
        const hash = hashText(lastMessageText());
        if (floor < 0 || !hash) return { ok: false };
        if (!getFloorCandidate(floor, hash)) return { ok: false };
        restoreCandidate(floor, hash);
        refreshRaw({ force: true });
        return { ok: true, cached: true, floor };
    } catch (e) {
        console.warn('[Bodycord] 切候选读记录失败', e);
        return { ok: false };
    }
}

/** 上一次「拼预设条目」时的渲染读数（只有数字 ✓；诊断报告读它） */
let _presetStats = { rendered: 0, skipped: 0 };

/**
 * 拼「来自酒馆预设的附加设定」那一段。
 * 只取用户在插件里勾选的条目，并且不做酒馆变量宏展开，
 * 免得往用户的酒馆里写变量。只替换 {{user}} / {{char}} 这两个最安全的。
 *
 * ★ 预设条目正文里也可能带**提示词模板的代码**（`<% ... %>`）——
 *   直接发过去，推演会读到源码 ✗
 *   ⇒ 跟世界书那一套**完全同一个口径**（见 pt-ejs.js）：
 *     · 提示词模板装着且开着 ⇒ 先请它渲染，拿到的就是主 API 看到的那段字 ✓
 *     · 没装 / 它自己关着 ⇒ 原样发（跟主 API 同口径，不擅自改 ✗）
 *     · 渲染失败 ⇒ **这一条一个字都不发**（宁可少一条，也绝不喂源码 ✓）
 *   ⚠️ 顺序要跟主 API 一致：先做宏替换（{{user}} / {{char}}），再让提示词模板渲染 ✓
 */
async function buildPresetText() {
    const s = settings();
    const picked = s.api?.presetEntries || {};
    if (!Object.keys(picked).some(k => picked[k])) { _presetStats = { rendered: 0, skipped: 0 }; return ''; }
    try {
        const { selectedPresetEntries, safeSubstitute } = await import('./presets.js');
        const { hasEjs, ptRenderReady, renderEjsText } = await import('./pt-ejs.js');
        const entries = await selectedPresetEntries(picked);
        if (!entries.length) { _presetStats = { rendered: 0, skipped: 0 }; return ''; }
        const user = userDisplayName();
        const char = targetList().map(t => displayName(t)).filter(Boolean)[0] || '';
        let rendered = 0, skipped = 0;
        const parts = [];
        for (const e of entries) {
            let body = safeSubstitute(e.content, user, char).trim();
            if (hasEjs(body) && ptRenderReady()) {
                const out = await renderEjsText(body);
                if (out === null) { skipped++; continue; }   // 渲染失败 ⇒ 这一条不发 ✗
                body = out.trim();
                rendered++;
            }
            parts.push(`【${e.name}】\n${body}`);
        }
        _presetStats = { rendered, skipped };
        return parts.join('\n\n');
    } catch (e) {
        console.warn('[Bodycord] 读取预设条目失败', e);
        _presetStats = { rendered: 0, skipped: 0 };
        return '';
    }
}

/**
 * 预设条目诊断 —— 回答「勾选的那几条到底发出去没有」。
 *
 * 结论先行：真的会发，但只发进「推演 API」的提示词，
 * 不会进正文生成 —— 这两件事很容易被误解成「勾了没反应」。
 * 平时不发的两种原因：① 一条都没勾；② 勾了但预设里那个条目本身是关着的。
 */
export async function describePresetInjection() {
    const s = settings();
    const picked = s.api?.presetEntries || {};
    const checked = Object.keys(picked).filter((k) => picked[k]);
    const out = {
        '选了哪个预设': s.api?.presetName || '(没选)',
        '勾选的条目数': Object.keys(picked).length + ' 个键 / 其中 ' + checked.length + ' 个是 true',
        '勾选的条目': checked.length ? checked.join(' ／ ') : '(一条都没勾 → 不会发任何预设内容)',
        '发给谁': '只发给「插件 API」的提示词；不进正文生成',
    };
    try {
        const text = await buildPresetText();
        out['实际拼出来的文字长度'] = text ? text.length + ' 字' : '0 字（没东西可发）';
        if (_presetStats.rendered || _presetStats.skipped) {
            out['含模板代码的条目'] = '已渲染 ' + _presetStats.rendered + ' 条'
                + (_presetStats.skipped ? '；渲染失败已跳过 ' + _presetStats.skipped + ' 条' : '');
        }
        out['实际拼出来的文字'] = text || '(空)';
    } catch (e) {
        out['实际拼出来的文字'] = '出错：' + (e?.message || e);
    }
    return out;
}

/** 候选致孕方名单：只收第一层、去空白、去重，并去掉写不出名字的那些 */
function cleanCandidateNames(raw) {
    const out = [];
    for (const x of (Array.isArray(raw) ? raw : [])) {
        // ⚠️ 它有时会报成两层（每个胎儿一份名单）⇒ 只取第一层，别抛错 ✗
        //   （抛错会被外面的 catch 吞掉，连刚掷出来的判定结果一起丢）
        const v = String(Array.isArray(x) ? x[0] : x).trim();
        if (!v || v === '未标注' || /^(未知|unknown)$/i.test(v)) continue;
        if (!out.includes(v)) out.push(v);
    }
    return out;
}

/**
 * ★★ 无月经档的受精判定（2026-10-20）：没有周期 ⇒ **这一轮结束判一次，判完清零**。
 *
 * 为什么单独一条路：判定本来要先有"周期第几天"（窗口结束才判），这一档没有周期，
 *   但玩家照样要能怀（这是 A 档设计里明确留的）。⇒ 时机改成"这一轮把账记完之后判一次"，
 *   判定值 ＝ 这一轮攒下的累计受孕率（`amenorrheaLedgerOf`），判完就把零点推到现在，
 *   下一轮从 0 重新累计。
 *
 * 成功之后照旧走着床那两步（着床天数 1d5 → 6~10 天；到日子再判一次是否着床），
 *   只是着床完成日从**判定那天**往后数（没有排卵日可加）。
 */
/**
 * ★★ 到着床日再掷着床判定（默认档；settings 的 `implantJudgeOnDay`）。
 *
 * 为什么单独一步：受精那轮只掷了「几天后见分晓」（要拿它算哪天），判定本身留到这里。
 * 剧情一口气跳过那一天也没关系：只要日子到了（含已经过了），这一轮就补掷一次，
 *   结果照样钉在原来那条判定记录上 ⇒ 玩家不用回滚重玩 ✓
 * ⚠️ 只掷一次：`implantPassed` 一旦有值就再不动（回滚 / 重推都不改 ✓）
 */
/**
 * ★★ 采信「剧情明确给出的怀孕结论」（2026-10-20）。
 *
 * 分工：这一格是**只有剧情知道的事实**，所以让引擎报（插件不读正文 ✗）。
 *   · 「已确认怀孕」⇒ 直接采信，哪怕还没到着床日（剧情说怀了就是怀了）
 *   · 「已确认没怀孕」⇒ **只有到着床日之后才采信**：早于那天的阴性只是验不出来，
 *     不能当结论（否则会把真怀上的判没 ✗）
 * ⚠️ 已经定过的（implantPassed 有值）一律不再改。
 */
function applyPregnancyVerdict(t, item) {
    const key = String(t?.key || '');
    if (!key) return;
    const raw = String(item?.pregnancy_verdict || '').trim();
    if (!raw || /^无$/.test(raw)) return;
    let j = null;
    try { j = getOvuJudgment(key); } catch { return; }
    if (!j || j.passed !== true || !j.implantDays) return;
    if (j.implantPassed === true || j.implantPassed === false) return;
    const isPregnantWord = /怀孕/.test(raw) && !/没怀孕|未怀孕|没怀上|未受孕/.test(raw);
    if (isPregnantWord) {
        try {
            patchOvuJudgment(key, {
                implantPassed: true,
                implantJudge: { value: null, source: '剧情确认' },
                storyConfirmed: true,
            });
            console.log('[Bodycord] 剧情已确认怀孕（' + (displayName(t) || key) + '）：直接采信');
        } catch { /* 记不上下一轮再来 */ }
        return;
    }
    const isNotPregnant = /没怀孕|未怀孕|没怀上|未受孕|阴性/.test(raw);
    if (!isNotPregnant) return;
    // 太早验不出来 ⇒ 着床日之前不采信
    let reached = false;
    try {
        if (periodModeOf(key) === 'amenorrhea') {
            const dd = String(j.doneDate || '');
            const today = currentDate() || '';
            const left = (dd && today) ? diffDays(today, dd) : null;
            reached = left !== null && left <= 0;
        } else {
            const ovu = Number(bodyCycleParamsOf(key)?.ovu) || 14;
            const done = ovu + Number(j.implantDays);
            const now = cycleDayNum(key);
            reached = now !== null && Number.isFinite(now) && now >= done;
        }
    } catch { reached = false; }
    if (!reached) {
        console.log('[Bodycord] 剧情说没怀孕但还不到着床日（' + (displayName(t) || key) + '）：太早，不采信');
        return;
    }
    try {
        patchOvuJudgment(key, {
            implantPassed: false,
            implantJudge: { value: null, source: '剧情确认' },
        });
        console.log('[Bodycord] 剧情已确认没怀孕（' + (displayName(t) || key) + '）：采信');
    } catch { /* 记不上不影响 */ }
}

/**
 * ★ 这一轮是不是「血脉遗传特质」真正会发的那一轮 —— 2026-10-23
 *
 * 为什么需要它：遗传要读"双方已有的设定"，可世界书 / 角色描述 / 用户角色设定
 *   **这三颗开关可能全关着** ⇒ 那一轮的遗传检查只能填「本次无遗传特质」。
 *   ⇒ 在「遗传判定时自动带一次」开着时，这一轮临时把世界书与人设描述带上
 *     （只看这一轮，**不改任何开关的存值** ✓）。
 *
 * 三个条件缺一不可：
 *   ① 本体模块开着（没开就根本不会问遗传）；
 *   ② `heritage` 门控开着 —— 门控**关掉**的语义是"这格不拦"（每轮都发），
 *      那种情况下每轮都带世界书就变成默认吃 token ✗；
 *   ③ 名单里有人**已孕且还没发过**（跟 `heritage_once` 门控同一判据 ✓）。
 */
function heritageAutoRoundNow(roster) {
    try {
        if (!isModuleOn('heritage')) return false;
        if (wiHeritageAuto() !== true) return false;
        if (!isGateEnabled('heritage_once')) return false;
        return (roster || []).some((t) => {
            try {
                // ⚠️ 临时带世界书只做**已孕之后**那几轮：门控按 conception 走的话，
                //   受孕窗口里也会是 true ⇒ 每轮都塞世界书会白烧 token ✗
                return isPregnant(t) && heritageDue(t);
            } catch { return false; }
        });
    } catch { return false; }
}

function settleImplantFor(t) {
    // ★ 撤销之后只有推演能把它切回来（见 store 的 conceiveHold ✓）
    try { if (state().conceiveHold === true) return; } catch { /* 忽略 */ }
    const key = String(t?.key || '');
    if (!key) return;
    if (settings().implantJudgeOnDay === false) return;      // 另一档在受精时就掷过了
    let j = null;
    try { j = getOvuJudgment(key); } catch { return; }
    if (!j || j.passed !== true || !j.implantDays) return;
    if (j.implantPassed === true || j.implantPassed === false) return;   // 已经定了（含剧情确认）
    // ★★ 2026-10-23（需求方问过默认是不是 80%）——
    //   原来认不出那条「着床判定（D100）：1-80 着床成功…」就直接**不掷**，
    //   而 syncPregnancyState 见到"没判过"会当没失败 ⇒ 到日即成 100% 成功 ✗
    //   ⇒ 认不出时退回模块自带的默认 1-80（并留日志），别让"少一行字"变成必中。
    const r = (() => {
        try {
            const got = implantRangeOf();
            if (got && Array.isArray(got.ok)) return got;
            console.warn('[Bodycord] 怀孕判定模块里没认出着床率那行，按默认 1-80 判');
            return { ok: [1, 80], fail: [81, 100] };
        } catch { return { ok: [1, 80], fail: [81, 100] }; }
    })();
    // 到日子了没有
    let reached = false;
    try {
        if (periodModeOf(key) === 'amenorrhea') {
            const dd = String(j.doneDate || '');
            const today = currentDate() || '';
            const left = (dd && today) ? diffDays(today, dd) : null;
            reached = left !== null && left <= 0;
        } else {
            const ovu = Number(bodyCycleParamsOf(key)?.ovu) || 14;
            const done = ovu + Number(j.implantDays);
            const now = cycleDayNum(key);
            reached = now !== null && Number.isFinite(now) && now >= done;
        }
    } catch { reached = false; }
    if (!reached) return;
    const roll = rollImplantJudge();
    const passedI = (roll.value >= r.ok[0] && roll.value <= r.ok[1]);
    try {
        patchOvuJudgment(key, { implantJudge: roll, implantPassed: passedI });
    } catch { /* 记不上就不记，下一轮再来 ✓ */ }
    if (!passedI) {
        try {
            if (settings().notifyConceive !== false) {
                const who = displayName(t) || key;
                upsertAlert({
                    kind: 'implant_fail', target: key, name: who,
                    date: String(j.doneDate || '') || currentDate() || '',
                    note: who + ' 受精成功但没着床',
                });
            }
        } catch { /* 记不上不影响正事 */ }
    }
    console.log('[Bodycord] 着床判定（到日子了才掷）：' + (displayName(t) || key)
        + ' 掷出 ' + roll.value + ' → ' + (passedI ? '着床成功' : '没着床'));
}

function judgeAmenorrheaFor(t) {
    const key = String(t?.key || '');
    if (!key) return { judged: false, why: '没有对象键' };
    if (!canBePregnantPerson(t)) return { judged: false, why: '不能怀孕' };
    if (isPregnant(t)) return { judged: false, why: '已经怀孕' };
    // 这一轮没攒下新东西 ⇒ 不判、也不动清零点（不然没发生性行为的轮次也会把累计抹掉）
    const ledger = (() => { try { return amenorrheaLedgerOf(key); } catch { return null; } })();
    if (!ledger || !(ledger.count > 0)) return { judged: false, why: '这一轮没有新增' };
    const rate = Number(ledger.rate) || 0;
    if (!(rate > 0)) {
        setAmenorrheaMark(key, Date.now());
        return { judged: false, why: '这一轮的点数是 0' };
    }
    const r2 = runFertilizationJudgment(rate, key);
    if (!r2.ok) return { judged: false, why: '掷不出来' };
    const cand = ledger.candidates || [];
    const locks = !r2.passed
        ? null
        : (!cand.length
            ? null
            : (cand.length === 1
                ? [{ child: 1, roll: null, impregnator: cand[0] }]
                : lockImpregnatorsPerChild(new Array(IMPREGNATOR_SLOTS).fill(cand))));
    if (r2.passed) setImpregnatorLocks(locks, key);
    else setImpregnatorLocks(null, key);
    const today = (() => { try { return currentDate() || ''; } catch { return ''; } })();
    setOvuJudgment({
        round: (state().snapshots || []).length + 1,
        lifeNote: ledger.dead > 0 ? `（${ledger.dead} 批已失效）` : '',
        basis: (() => { try { return judgeBasisOf(); } catch { return 'cumulative'; } })(),
        sub: '',
        day: null,
        rate: r2.rate,
        judgeValue: r2.judgeValue,
        roll: r2.roll,
        passed: r2.passed,
        implantDays: r2.implantDays,
        implantRoll: r2.implantRoll,
        implantJudge: r2.implantJudge,
        implantPassed: r2.implantPassed,
        // ★ 着床完成日：从**判定那天**往后数（这一档没有排卵日 ✓）
        doneDate: (r2.passed && r2.implantDays && today)
            ? (addDays(today, Number(r2.implantDays)) || '') : '',
    }, key);
    // ★ 判完清零：下一轮从 0 重新累计（成功也清，这一胎已经定了 ✓）
    setAmenorrheaMark(key, Date.now());
    // ★ 2026-11-08 产后恢复：恢复期内**怀上** ⇒ 恢复期当场结束，
    //   周期按「排卵日＝今天」起算（这样孕周还是 LMP 那套，跟正常受孕一个口径 ✓）
    if (r2.passed) {
        try { conceiveDuringPostpartum(key, today); } catch { /* 交接不了不影响这一笔判定 */ }
    }
    console.log(`[Bodycord] 受精判定（无月经档，本轮一次）：本轮累计 ${r2.rate}%`
        + ` → 判定值 ${r2.judgeValue}% · 掷出 ${r2.roll.value} → ${r2.passed ? '受精成功' : '未受精'}`
        + (r2.implantJudge ? `｜着床判定 掷出 ${r2.implantJudge.value} → ${r2.implantPassed ? '着床成功' : '没着床'}` : ''));
    return { judged: true, why: '已判定', rate: r2.rate, passed: r2.passed };
}

/**
 * ★★ 一个对象的「本周期受精判定」—— 时机与判定值都由插件自己算
 *    （判定时机不能丢给模型：它只能在正文写出来的时候顺手报一个数，
 *     而窗口最后一天当天报，同一轮里后写出来的行为就赶不上了 ✗）
 *
 * 三条规则：
 *   ① **时机**：这个对象的周期日**过了受孕窗口最后一天**（窗口最后一天 = 排卵日 ＋ 卵子存活天数）
 *      且本周期还没判过。窗口 = 排卵日前一天 到 排卵日 ＋ 这一族卵子能受精的天数 ✓
 *      （这样窗口内**每一轮**报上来的行为都来得及入账；提前到窗口最后一天当天判，
 *        同一轮里后写出来的行为就赶不上了 ✗）
 *   ② **判定值**：窗口结束那一刻的累计（账本里"窗口内 + 判定时仍有活精子"的批次之和）。
 *      剧情一口气跳过整段窗口时，也是回溯到那一刻，不吃它当轮报的数字 ✓
 *   ③ **跳过**：设定不能怀孕的对象连骰子都不掷；已怀孕、本周期没有可判定批次的也跳过 ✓
 *
 * @param {object} t 追踪对象的档案（roster 里那一份）
 * @param {string[]} rejudgeKeys 「按新设定重判」名单（在里面的人不受"本周期只判一次"约束）
 * @param {string[]} aiCandidates 这一轮它报的候选名单（账本攒不出来时的兜底）
 * @returns {{judged:boolean, why:string, rate?:number, from?:string}}
 */
function judgeCycleFor(t, rejudgeKeys = [], aiCandidates = []) {
    const key = String(t?.key || '');
    if (!key) return { judged: false, why: '没有对象键' };
    // ✗ 设定为不能怀孕 ⇒ 连骰子都不掷
    if (!canBePregnantPerson(t)) return { judged: false, why: '不能怀孕' };
    // ✗ 已经怀孕 ⇒ 本周期不可能再受精
    if (isPregnant(t)) return { judged: false, why: '已经怀孕' };
    const day = (() => { try { return Number(cycleDayNow(key)) || 0; } catch { return 0; } })();
    if (!day) return { judged: false, why: '读不到周期日' };
    // ★ 2026-11-08：交配后排卵的族，本周期还没被诱发排卵 ⇒ 没有窗口、不判
    //   （不是"还没到日子"，是"还没排卵"✓）
    const bpNow = (() => { try { return bodyCycleParamsOf(key) || {}; } catch { return {}; } })();
    if (bpNow.induced === true && bpNow.pending === true) {
        return { judged: false, why: '交配后排卵：本周期还没排卵' };
    }
    let ovu = 14;
    try { ovu = Number(bodyCycleParamsOf(key)?.ovu) || 14; } catch { /* 读不到就按默认 14 */ }
    // ★ 2026-11-13（精子卵子存活 第二批）：窗口最后一天 = 排卵日 ＋ 这一族的卵子存活天数。
    //   人类 1 天时还是原来的「排卵日 +1」，一个字没变 ✓；读不出来才退回 +1。
    const windowLast = (() => {
        try {
            const w = windowLastDayOf(key);
            return Number.isFinite(Number(w)) ? Number(w) : ovu + 1;
        } catch { return ovu + 1; }
    })();
    // 过了窗口最后一天才判（窗口内每一轮报上来的行为都还来得及入账 ✓）
    if (day < windowLast + 1) return { judged: false, why: '窗口还没结束' };

    // ★ 本周期只判一次：
    //   推演每轮都扫一遍，不拦的话同一个周期会被反复重掷、覆盖上一次结论 ✗
    //   判据：同一个周期内已经有一条没结算的判定 ⇒ 不重掷。
    //   ⚠️ 「同一个周期」用**周期日**比出来（判定那天的周期日 ≤ 今天的周期日）——
    //     一旦翻进新周期（周期日变小）就自动放行 ✓（读不到周期日就放行，宁可照旧也别锁死 ✓）
    //   ⚠️ 两个口子必须留：
    //     ① 「按新设定重判」（rejudge）—— 那正是要推翻旧结论 ✓
    //     ② 周期结算之后 —— settleCycle 会给旧判定打 settled，getOvuJudgment 就读不到了 ✓
    let judgedBefore = null;
    try { judgedBefore = getOvuJudgment(key); } catch { /* 读不到就照旧判 */ }
    // ★ 判定当天的周期日**存成数字**读回来：
    //   以前只有一个展示串 `sub` 可抠数字，而**无月经档的 sub 恒为「—」** ⇒ 抠不到 ⇒
    //   这条守卫对整类对象**永久失效**：每轮推演都重掷一次、覆盖上一次结论 ✗
    //   （跟 [生理周期模块]/[核心监测系统] 那句"只判一次、已锁定必须沿用"直接冲突）
    //   老记录没有 `day` 字段 ⇒ 才退回解析 sub（兼容旧数据 ✓）
    const judgedDaySaved = Number(judgedBefore?.day);
    const judgedDay = (Number.isFinite(judgedDaySaved) && judgedDaySaved > 0)
        ? judgedDaySaved
        : Number(String(judgedBefore?.sub || '').match(/\d+/)?.[0] || 0);
    const skipJudge = !!(judgedBefore && judgedDay && day >= judgedDay && !rejudgeKeys.includes(key)
        // ★ 2026-11-09：重推**更早**的楼层（补推）⇒ 那条旧判定不作数，要重新掷
        //   （不然重推 117 楼会拿 119 楼那条旧结论把它锁死：怎么推都不掷 ✗）
        && !(() => {
            const jf = Number(judgedBefore?.floor);
            const cf = Number(_judgeFloorNow);
            return Number.isFinite(jf) && Number.isFinite(cf) && cf < jf;
        })());
    if (skipJudge) return { judged: false, why: '本周期已经判过' };

    // ★ 判定值按**判定口径**取（设置里的两档，见 `judgeBasisOf()`）：
    //   'cumulative'（默认）＝窗口结束那一刻的累计受孕率（已计入的贡献不因失活扣掉；
    //     失活的批次只不再当致孕方，不减少累计 ✓）
    //   'alive'＝只算窗口结束那一刻还活着的那几批（失活的批次不进判定值 ✓）
    let ledger = { rate: 0, alive: 0, dead: 0, candidates: [], basis: judgeBasisOf(), inWindow: 0 };
    try { ledger = fertilityThroughDay(key, windowLast) || ledger; } catch { /* 算不出来走兜底 */ }
    const basis = (ledger.basis === 'alive') ? 'alive' : 'cumulative';
    let rate = Number(ledger.rate) || 0;
    let from = '本周期记录';
    let lifeNote = ledger.dead > 0
        ? (basis === 'alive'
            ? `（${ledger.dead} 批已失活，不计入判定）`
            : `（${ledger.dead} 批已失活，仍计入累计）`)
        : '';
    // ★★ 'alive' 档的 0 分不是"没有账本"，而是"窗口内那几批到判定时全死光了" ——
    //   这时候判定值就该是 0（掷什么都超不过）⇒ **不许退回它当轮报的累计数**，
    //   否则等于把这一档偷偷改成累计档，玩家切了档却看不出变化 ✗
    const zeroIsReal = (basis === 'alive' && Number(ledger.inWindow) > 0);
    if (!(rate > 0) && !zeroIsReal) {
        // ★ 兜底（两用写法）：账本里一条都算不出来时才用它报的累计率 ——
        //   两种真实情况会走到这儿：
        //     ① 玩家关掉了「受孕记录」⇒ 契约里根本不报内射 ⇒ 插件手上没有批次账本
        //     ② 剧情一口气跳过整段窗口，窗口内的行为是在那一跳里才被写出来的（记的日期已经跳过窗口了）
        //   ⚠️ 这条兜底算的是"当轮"的累计，比窗口末尾那个数略宽（过渡日那 15% 可能已经加进去了）
        rate = (() => { try { return Number(conceptionRate(t)) || 0; } catch { return 0; } })();
        from = '它当轮报的累计率（兜底）';
        lifeNote = '';
    }
    if (!(rate > 0)) {
        // ★ 'alive' 档、窗口内那几批全死光了 ⇒ 判定值就是 0，照样往下判（掷什么都超不过）
        //   日志说明白一点，免得以后看日志以为是"没账本"
        if (zeroIsReal) {
            console.log('[Bodycord] 受精判定（' + (displayName(t) || key) + '）：窗口内 ' + ledger.inWindow
                + ' 批到判定时全已失活，判定值 0%');
        } else {
            console.log('[Bodycord] 受精判定跳过（' + (displayName(t) || key) + '）：本周期没有可参与判定的批次');
            return { judged: false, why: '本周期没有可参与判定的批次' };
        }
    }
    // ★ 这一判定用的哪个口径 ⇒ 随记录存下来（面板/受孕记录照记录上的说，不照"现在设置里选哪档"）
    //   ⚠️ 退回"它当轮报的累计率"那条路上，口径根本没参与 ⇒ 存空串，别让面板替它编一个 ✗
    const basisUsed = (from === '本周期记录') ? basis : '';

    // ★ 候选名单（窗口内攒的并集）：
    //   ① 账本攒出来的那份 —— 窗口内、判定时仍有活精子的那批人（谁在窗口内真的入过账就是谁 ✓）
    //   ② 它这一轮报的那份 —— 有些高危行为它没记成内射记录，但它知道 ✓
    //   ⇒ 两边**并起来**用（受孕记录关掉时账本是空的，那就只剩它报的那份，照样能用 ✓）
    const cand = [];
    for (const v of [...(ledger.candidates || []), ...cleanCandidateNames(aiCandidates)]) {
        if (!cand.includes(v)) cand.push(v);
    }

    const r2 = runFertilizationJudgment(rate, key);
    if (!r2.ok) {
        console.warn('[Bodycord] 受精判定没执行：' + r2.error);
        return { judged: false, why: '掷不出来' };
    }
    // ★ 判定这一轮就把胎位掷满（子1 到子4，各自独立从候选池里掷一次）✓
    //   为什么不在胎数判出来之后再补掷：受精成功却**着床失败**时，补掷永远不会发生
    //   ⇒ 骰子页签上缺一半、看起来很怪 ✗（要的是一次掷完）
    //   ⚠️ 只有一个候选 ⇒ 每胎必然都是他，不用掷（省得骰子页签上白多出 4 颗没意义的骰子）
    //   ⚠️ 按对象分账：判定和锁定都挂到这个对象身上（别人的锁定不会被清 ✗）
    const locks = !r2.passed
        ? null
        : (!cand.length
            ? null
            : (cand.length === 1
                ? [{ child: 1, roll: null, impregnator: cand[0] }]
                : lockImpregnatorsPerChild(new Array(IMPREGNATOR_SLOTS).fill(cand))));
    // ★ 只有**受精成功**才锁定致孕方 —— 未受精没有"这一胎"，锁了只会让面板/计算说明
    //   出现「未受精 | 致孕方锁定：子1→谁」这种自相矛盾的话✗
    if (r2.passed) setImpregnatorLocks(locks, key);
    else setImpregnatorLocks(null, key);
    // ★ **着床完成那天的剧情日期**（受精记录用到；成就也用它当"这一次"的身份）
    const fertDoneDate = (() => {
        if (!r2.passed || !r2.implantDays) return '';
        try {
            const csd = cycleStartDateOf(key);
            if (!csd) return '';
            const doneDay = Math.round((Number(bodyCycleParamsOf(key)?.ovu) || 14) + Number(r2.implantDays));
            return addDays(csd, doneDay - 1) || '';
        } catch { return ''; }
    })();
    setOvuJudgment({
        round: (state().snapshots || []).length + 1,
        // ★ 2026-11-09：这一条判定是在哪一楼判的（重推更早的楼层时，它不算数 ✓）
        floor: (_judgeFloorNow === null || _judgeFloorNow === undefined) ? null : _judgeFloorNow,
        lifeNote,
        // ★ 判定口径（'cumulative' / 'alive' / '' = 退回它报的数，口径没参与）
        basis: basisUsed,
        sub: t?.profile?.sub || '',
        // ★ 判定当天的周期日（**数字**）—— 上面那条"本周期只判一次"的守卫读它 ✓
        //   （展示串 sub 靠不住：无月经档恒为「—」）
        day,
        rate: r2.rate,
        judgeValue: r2.judgeValue,
        roll: r2.roll,
        passed: r2.passed,
        implantDays: r2.implantDays,
        implantRoll: r2.implantRoll,
        // ★ 着床判定（2026-10-14）：`implantPassed = false` ⇒ 这个周期不会怀孕
        //   （`syncPregnancyState` 据此不切孕 + 到着床日弹一条提醒 ✓）
        implantJudge: r2.implantJudge,
        implantPassed: r2.implantPassed,
        // ★ **着床完成那天的剧情日期**顺手存下来 ——
        //   预产期要拿它加"种族孕期长度"；现在存下就不用事后去反推
        //   （反推依赖"当时的周期日"，剧情推着走之后那个数就对不上了 ✗）
        doneDate: fertDoneDate,
    }, key);
    // ★ 「中招」标记也归插件 —— 受精成功了、这个人在锁定名单里、这一笔又在受孕窗口内
    //   ⇒ 让账本自己标（AI 不用再贴这个标记 ✓）
    try { markConceivedInsems(key, windowLast); } catch { /* 标不上不影响判定 */ }
    console.log(`[Bodycord] 受精判定（插件掷）：窗口 Day${windowLast} 截止，累计 ${r2.rate}%（${from}）`
        + ` → 判定值 ${r2.judgeValue}%${basisUsed === 'alive' ? '（口径：仅存活精子）' : ''} · 掷出 ${r2.roll.value} → ${r2.passed ? '受精成功' : '未受精'}`
        + (r2.implantJudge ? `｜着床判定 掷出 ${r2.implantJudge.value} → ${r2.implantPassed ? '着床成功' : '没着床'}` : ''));
    return { judged: true, why: '已判定', rate: r2.rate, from, passed: r2.passed };
}

/**
 * ★★ A5（2026-10-14）：**胎数 / 孩子性别由插件判**（表从正文读，数从这一轮的池里取）。
 *
 * 判据：这个对象孕上了、还没判过这一胎 —— 就在这一轮判掉，结果存进 `targets[key].fetusPlan`。
 *   表与池都在插件手上（正文里那张表 + 自己发的随机数）⇒ "取数 + 查表"本来就该它干 ✓
 *
 * 取数口径（跟正文那句一致）：
 *   ① 引擎这轮要是在 rollsUsed 里报了用途「胎数判定」/「子N性别」/「同卵判定」的数 ⇒ **用它报的**
 *      （玩家自定义的正文还让它判时，两边就不会打架 ✓）
 *   ② 没报（现在默认就是这条）⇒ 插件从这一轮的池子里**按顺序取没被用过的 R**，
 *      并且以 `by: 'plugin'` 记进这一轮的取用账（骰子页上会和"引擎取的"分开显示 ✓）
 *
 * ★ 顺序：胎数 → 同卵/异卵 → 性别。
 *   同卵只在**胎数 ≥ 2** 时掷；判成同卵 ⇒ 只掷一颗性别（其余照抄子1），
 *   并把逐胎锁定并到子1 那条（**同卵不可能异父** ✓）。正文那段认不出 ⇒ 老行为一字不变 ✓
 *
 * ⚠️ 人外那两套按族逐行判（表在人外包里，格式是 markdown 表格）⇒ **先不接管**，
 *   老行为一字不变（那两套继续由引擎按行判 ✓）
 * ⚠️ 表认不出 / 数不够 ⇒ 什么都不做（下一轮再看 ✓）
 *   （导出是给自测真调它用的 —— 这条 glue 光看源码字符串不算验过 ✓）
 */
/**
 * 双方设定（受孕方 persona + 致孕方角色卡）—— 给「当场重判血脉遗传」用 ✓
 * 只截前一段，够模型认人就行；拿不到就只给名字（不编）✓
 */
/** 角色卡里**内嵌的那本书**（v2 卡的 `data.character_book`）—— 很多合并卡把人物设定放这里 ✓ */
function cardLoreText(c, limit = 4000) {
    try {
        const entries = c?.data?.character_book?.entries || c?.character_book?.entries || [];
        const parts = [];
        for (const e of entries) {
            if (!e || e.enabled === false) continue;
            const txt = String(e.content || '').trim();
            if (!txt) continue;
            const nm = String(e.name || e.comment || '').trim();
            parts.push(nm ? `【${nm}】${txt}` : txt);
            if (parts.join('\n').length > limit) break;
        }
        return parts.join('\n').slice(0, limit);
    } catch { return ''; }
}

function coupleSettingsText(t, opts = {}) {
    try {
        const ctx = getCtx() || {};
        const wantDesc = opts.desc !== false;
        const out = [];
        let pdesc = '';
        try {
            const pu = ctx.power_user || {};
            const pid = pu.default_persona || Object.keys(pu.persona_descriptions || {})[0] || '';
            pdesc = String(pu.persona_descriptions?.[pid]?.description || '');
        } catch { /* 忽略 */ }
        out.push('受孕方：' + String(ctx.name1 || '玩家')
            + (pdesc ? '（设定：' + pdesc + '）' : ''));
        const locks = (() => { try { return getImpregnatorLocks(t?.key) || []; } catch { return []; } })();
        const names = [...new Set(locks.map((x) => String(x?.impregnator || '').trim()).filter(Boolean))];
        for (const nm of names) {
            const c = (ctx.characters || []).find((x) => String(x?.name || '') === nm);
            const desc = (wantDesc && c) ? [c.description, c.personality].filter(Boolean).join('\n') : '';
            const lore = (wantDesc && c) ? cardLoreText(c) : '';
            out.push('致孕方：' + nm + (desc ? '（设定：' + desc + '）' : '')
                + (lore ? '\n【卡内嵌书】\n' + lore : ''));
        }
        // ★★ 2026-10-24（需求方：API 偷懒都写无）——
        //   本聊天用的是一张**合并角色卡**：致孕方不是独立的 character ⇒
        //   上面按名字找会落空，短请求就只带了受孕方、没带致孕方设定 ✗
        //   ⇒ 补上本聊天那张角色卡；如果里面能找到致孕方的名字，就截**名字附近**那一段（不整张塞）✓
        try {
            const cardName = String(ctx.name2 || '');
            const card = (ctx.characters || []).find((x) => String(x?.name || '') === cardName);
            if (card && !names.includes(cardName) && wantDesc) {
                const full = [card.description, card.personality].filter(Boolean).join('\n');
                let excerpt = full.slice(0, 3000);
                for (const nm of names) {
                    const i = full.indexOf(nm);
                    if (i >= 0) {
                        excerpt = full.slice(Math.max(0, i - 1500), i + 2500);
                        break;
                    }
                }
                out.push(`本聊天的角色卡：${cardName}（设定：${excerpt}）`);
                const lore = cardLoreText(card);
                if (lore) out.push('【本聊天卡内嵌书】\n' + lore);
            }
        } catch { /* 忽略 */ }
        return out.join('\n');
    } catch { return ''; }
}

/**
 * ★★ 2026-10-23（需求方：当场重新 ROLL）——
 *   血脉遗传特质不是插件掷的；这里**点一下当场发一次短请求**，只判显性 / 隐性，
 *   拿回来立刻写进 d6（`applyHeritageNow`）✓
 *   ⚠️ 会花一次 API；输入只带双方设定 / 胎数性别 / 当前 d6，不跑整轮推演 ✓
 */
export async function rollHeritageNow(key) {
    const t = state().targets?.[String(key || '')];
    if (!t) throw new Error('找不到这个对象');
    if (String(t?.vars?.Is_Pregnant ?? '').toLowerCase() !== 'true') throw new Error('现在没怀孕');
    // 先把 d6 按 plan 落一遍（没写 d6 时也能判）✓
    try { applyFetusPlanOf(key); } catch { /* 忽略 */ }
    const f = parseFetus(t.profile?.d6 || '');
    const plan = t.fetusPlan;
    const count = Math.max(1, Number(plan?.count) || f.kids.length || 1);
    const mod = (() => {
        try {
            const a = String(moduleTextRaw('heritage', key) || '');
            const b = isXeno(t) ? String(moduleTextRaw('heritage_xeno', key) || '') : '';
            return [a, b].filter(Boolean).join('\n\n');
        } catch { return ''; }
    })();
    // ★ 2026-11-07：一窝几百上千个时不逐条列（提示词会被撑爆 ✗）——
    //   列前 20 行，后面补一句整批；数量本身照实写 ✓
    const bulkRows = Math.min(count, 20);
    const kidsTxt = Array.from({ length: bulkRows }, (_, i) => {
        const k = f.kids[i] || {};
        return `子${i + 1}：${String(k.race || '人类')} ${String(k.sex || '未知')}`;
    }).join('；') + (count > bulkRows ? `；其余 ${count - bulkRows} 个整批（同上）` : '');
    // ★★ 2026-10-24（需求方：当场重判和正常流程用同一个功能）——
    //   不另开开关：直接走「遗传判定时自动带一次」那一颗，跟正常推演同一套 ✓
    // ★ 2026-11-06（第七批）：遗传这一轮按「编辑…」里勾的来源发；绑定条目有独立一格（bind）✓
    const auto = (() => { try { return wiHeritageAuto(); } catch { return true; } })();
    let wiText = '';
    try {
        if (!auto) {
            wiText = await prepareWorldInfoForJudge({ skipWi: true });
        } else {
            const hs = wiHeritageSources();
            const hb = hs.bind ? (() => { try { return heritageBoundsOf(key); } catch { return []; } })() : [];
            const src = { charBook: hs.charBook, globalBook: hs.globalBook, desc: hs.desc, persona: hs.persona };
            wiText = await prepareWorldInfoForJudge(hb.length ? { sources: src, bounds: hb } : { sources: src });
        }
    } catch { wiText = ''; }
    // ★ 2026-10-24：天赋档位同样由插件掷（跟正常遗传轮同一套）——
    //   没掷过（比如这一胎的胎数还没判出来）就这里补掷一次；已有就沿用 ✓
    let tal = null;
    try { tal = rollTalentFor(key); } catch { tal = null; }
    // ★ 显性来源也一起（跟正常遗传轮同一套）
    let domSrc = null;
    try { domSrc = rollDominantSrcFor(key); } catch { domSrc = null; }
    const domLines = (domSrc?.groups || []).map((g) => {
        const who = (g.kids || []).map((i) => `子${Number(i) + 1}`).join('、') || '整批';
        return `${who}${g.same ? '（同卵）' : ''}：掷出 ${g.roll}，${g.mode}`;
    });
    const talLines = (tal?.groups || []).map((g) => {
        const who = (g.kids || []).map((i) => `子${Number(i) + 1}`).join('、') || '整批';
        return `${who}${g.same ? '（同卵）' : ''}：掷出 ${g.roll}，结果是「${g.tier}」`;
    });
    const hasBulk = [...(domSrc?.groups || []), ...(tal?.groups || [])].some((g) => g && g.bulk);
    const sys = [
        '你只负责【血脉遗传特质】这一步，不要写别的。',
        mod,
        '只输出 JSON，格式：{"children":[{"i":1,"dominant":"显性外貌","recessive":"隐性携带","talent":"天赋，一整句话"}]}',
        'i 从 1 开始，每个孩子一条；没有就填空字符串。',
        '三个字段都要写出来（dominant / recessive / talent），不要省略任何一格。',
        '特质只能来自下面给出的双方设定和角色卡世界书，设定里没有的不要编。',
        '显性外貌：按系统给出的来源取（主要随受孕方 / 主要随致孕方 / 两边各取）；随一方写 1-2 项，两边各取写 2-3 项；只要任一方设定里写了外貌就必须写，不能写“无”；来源只用来决定从谁那儿挑，不要把来源词写进显性那一格；',
        '隐性携带：只写血脉、体质这类不可观察的内在特质；职业、身份、训练出来的能力不算隐性携带，归天赋；',
        '天赋：按系统给出的档位只写内容：直接写那项能力本身（哪一方设定里的哪一项职业、身份或能力带来的），不要写成「从受孕方继承…」这种来源句式；开头词可以是身份词 / 天赋词 / 能力词里的任意一类，后面必须接一句具体能做什么，两段之间用冒号隔开（不要把占位用的方括号写进值里），只有名词标签不算写完；内容里不许出现亲代的名字、也不许跟亲代比高低（比谁强是「强度」那一格的事）；也不要一口气堆一串本领，一项写透；不许照抄设定的字，有一串四五个字以上是原样搬来的就重写，改写只有转译、组合、加条件三种；不要把程度、强弱、起点写进这句；另外：「两边的天赋都拿到」这一档要在 d6 的「强度：」里写三种形态之一（同源加强＝超过父母双方／并列继承＝起点高于亲代／混合变异＝两样揉成一个新方向比原来宽），其余四档不用写强度；这一档也不是"双方所有能力都塞进来"，是从双方设定里挑真正能继承、跟这个孩子对得上的那几项；这一格最多两项，只有两边各拿到一项时才写第二项，每项都要有一句具体用途，不许把名词串连成一排；内容要跟档位对上：第一档完整、第二档比强的那位更进一步、第三档完整但只到某位水平、第四档零散片段只在某条件下成立、第五档只保留原能力的一环其余没有，用能做什么/不能做什么体现，不写形容词；这一格只记继承来的部分，不是全部本事也不是上限，不用补全；只写程度不算写完；不许写档位名，不许把名词堆在一起，不许加括号后缀，双方都没有可继承的天赋就写“无”；显性写完数一遍（随一方最多 2 项、两边各取最多 3 项），同一个部位只写一种说法（头发＝发色加发型算一个部位）；所有外貌都写在「显性：」后面，不要写到致孕方后面；天赋的用途只能来自设定，设定没写能做什么就只写最直接的用法；多胎每写完一胎跟前几胎逐字比，连续 6 个字以上相同就重写；',
        '只有双方设定里完全没有任何可继承特质时，才写“本次无遗传特质”。',
        '多胎时每个孩子各写一组，异卵之间不得整套相同（同卵只在组内一致，以该组第一个孩子为准）；异卵的天赋也不许一字不差，只换标点或顺序不算换，至少换一项能力或换一种用法。',
        hasBulk ? '这一批没有逐胎（卵群那种）：天赋与显性来源都按整批写一句整体描述，不要逐枚分。' : '',
        wiText ? ('【角色卡世界书】\n' + wiText) : '',
    ].filter(Boolean).join('\n');
    const user = [
        coupleSettingsText(t, { desc: true }),
        `胎数：${count}`,
        '每胎：' + kidsTxt,
        domLines.length ? ('显性来源（系统已掷好，照它写）：\n' + domLines.join('\n')
            + '\n主要随受孕方就从受孕方外貌里挑、致孕方只做点缀；主要随致孕方反过来；两边各取就是两边各至少一项。') : '',
        talLines.length ? ('天赋判定（系统已掷好，照它写）：\n' + talLines.join('\n')
            + `\n形态骰：${tal?.form || 1}（只在两边标签不同时用：1 混合变异，2 并列继承；标签相同时是同源加强，不用管它）`) : '',
        // ★ 2026-10-24（需求方的判断：不需要给模型看旧的）——
        //   这里是**重写**：旧 d6 一给，它就会照抄或觉得"已经有了"而省掉某一格 ⇒ 干脆不给 ✓
        '请判，只输出 JSON。',
    ].filter(Boolean).join('\n');
    const r = await chatCompletion([
        { role: 'system', content: sys },
        { role: 'user', content: user },
    ], { jsonMode: currentApi().jsonMode !== false });
    const j = extractJson(r?.text || '') || {};
    const arr = Array.isArray(j?.children) ? j.children : (Array.isArray(j) ? j : []);
    const list = [];
    for (let i = 1; i <= count; i++) {
        const hit = arr.find((x) => Number(x?.i) === i) || arr[i - 1] || {};
        list.push({
            i,
            dominant: String(hit?.dominant || '').trim(),
            recessive: String(hit?.recessive || '').trim(),
            talent: String(hit?.talent || '').trim(),
        });
    }
    const wrote = applyHeritageNow(key, list);
    // ★ 2026-10-24：当场重判这条路也要做同卵归一（正常推演那轮有，这里以前漏了）
    try { unifySameOvumTraits(key); } catch { /* 忽略 */ }
    // ★ 2026-10-24：强度由插件按档位填
    try { applyTalentStrength(key); } catch { /* 忽略 */ }
    return { wrote, children: list };
}

export function ensureFetusPlanFor(t) {
    try {
        if (!t || !t.key) return;
        if (fetusPlanOf(t.key)) return;                       // 这一胎判过了
        // ★★ 2026-12-08：**玩家自己填的那一胎先收成判定，一个骰子都不掷**。
        //   中途换插件的老档就靠这一步：不然"怀孕了但这一胎没判过"会被当成新的一胎，
        //   按族的分档重掷胎数与性别 ⇒ 手填的双胎男变单胎男 / 女。
        //   外部植入跳过（枚数是剧情给的，不按条目算 ✓）。
        if (!implantDateOf(t.key) && adoptFetusFromD6(t.key)) {
            console.log('[Bodycord] 手填的胎儿已收成判定（不重掷）：'
                + (displayName(t) || t.key));
            return;
        }
        // ★ 手改修正：玩家手改过 d6 ⇒ 这一轮别覆盖玩家那份（换了一胎时 `syncPregnancyState` 会交回 ✓）
        if (isProfileFieldFixed(t.key, 'd6')) return;
        // ★★ 2026-10-23（需求方的口径：**着床和胎儿不许同一轮判**）——
        //   切孕那一步会打上 `fetusPlanPending`：这一轮只算着床，胎数/性别留到**下一轮**。
        //   这里的"吃掉标记"就是"这一轮不判"，下一轮才真正开判 ✓
        if (t.fetusPlanPending === true) {
            try { delete t.fetusPlanPending; } catch { /* 忽略 */ }
            console.log('[Bodycord] 这一轮只判着床，胎数/性别留到下一轮');
            return;
        }
        if (String(t?.vars?.Is_Pregnant ?? '').toLowerCase() !== 'true') return;
        // ★★ 2026-11-08（三张人外规则退场）：人外也由插件按图鉴条目判，不再跳过 ✓
        //   以前这里见到人外就直接 return —— 因为那时人外的胎数/性别写在两张表里、由模型照表判。
        //   现在这些数字都在条目里（胎数分档 / 性别分档 / 同卵 / 孕期 / 发育段）⇒ 跟人类走同一条路 ✓
        //   ⚠️ 唯一的例外是**外部植入卵**：胎数是剧情塞进去的枚数，不能拿条目掷 ⇒ 不接管（模型照实报）✓
        if (implantDateOf(t.key)) return;
        const used = (getLastUsage() || []).slice();
        const byUse = (re) => {
            const hit = used.find((u) => re.test(String(u.for || '')) && Number.isFinite(Number(u.value)));
            return hit ? Number(hit.value) : null;
        };
        // 池子里"还没被用过"的那些 R（按编号顺序取 ✓）
        const pool = (() => { try { return currentPool(); } catch { return null; } })();
        const taken = new Set(used.map((u) => String(u.ref || '')));
        const takeNext = () => {
            if (!pool || Array.isArray(pool) || !Array.isArray(pool.R)) return null;
            for (let i = 1; i <= pool.R.length; i++) {
                const ref = 'R' + i;
                if (!taken.has(ref)) { taken.add(ref); return { ref, value: Number(pool.R[i - 1]) }; }
            }
            return null;
        };
        const picked = [];
        // ① 胎数
        let countVal = byUse(/胎数/);
        if (countVal === null) {
            const a = takeNext();
            if (!a) return;
            countVal = a.value;
            picked.push({ for: '胎数判定', ref: a.ref, value: a.value });
        }
        // ★ 2026-11-06（第三批）：**胎数分档先从图鉴条目读**（按这个对象绑的那一条），
        //   条目读不出（空着 / 写成别的样子）才回到规则正文那张表 —— 老行为一字不变 ✓
        const nByCodex = readCountOf(t.key, countVal);
        const n = (nByCodex.n >= 1) ? nByCodex.n : fetusCountOf(t.key, countVal);
        // ★ 2026-11-07：原来卡在 8，蜂蚁白蚁、鱼这类一窝几百上千的直接不接管 ✗
        //   （顺带修掉一个老 bug：猪 6-12 只、兔 4-12 只，9 只以上以前也会静默不判）
        if (!(n >= 1 && n <= 100000)) return;                  // 表认不出 / 离谱 ⇒ 不接管 ✓
        // ② 同卵 / 异卵（**只有多胎才掷**，单胎没什么同卵异卵之分 ✓）
        //   ★ 时机是：跟胎数同一轮、**排在性别前面**
        //     （同卵 ⇒ 各胎性别必然一样 ⇒ 下面只掷一颗就够了 ✓）
        //   表认不出（玩家把那段删了）⇒ 不掷 ⇒ sameOvum 保持 null ⇒ 照旧各自独立 ✓
        let ovumVal = null;
        let sameOvum = null;
        // ★ 第三批：同卵区间也先读条目；条目明确写「这一族不判同卵」⇒ 不掷（不退回正文 ✗）
        const ovPick = (() => {
            const r = readOvumOf(t.key);
            if (r && r.none) return { none: true };
            if (r && r.same) return { same: r.same, diff: r.diff };
            const o = fetusOvumRangeOf(t.key);
            return o ? { same: o.same, diff: o.diff } : null;
        })();
        const ovR = (n >= 2 && ovPick && !ovPick.none) ? { same: ovPick.same, diff: ovPick.diff } : null;
        if (ovR) {
            let v = byUse(/同卵|异卵/);
            let pickedOvum = null;
            if (v === null) {
                const a = takeNext();
                if (!a) return;                               // 数不够 ⇒ 这轮不判（别判半截 ✗）
                v = a.value;
                // ★ 2026-10-23（需求方：名字容易被误读成"掷出来的就是同卵"）——
                //   用途名写成「同卵 / 异卵判定」（说明它是在两者之间判一个），
                //   并把这个数对应的**结果**一起记下来，骰子页直接显示 `89（异卵）` ✓
                pickedOvum = { for: '同卵 / 异卵判定', ref: a.ref, value: a.value };
            }
            ovumVal = v;
            sameOvum = (v >= ovR.same[0] && v <= ovR.same[1]);
            if (pickedOvum) picked.push({ ...pickedOvum, result: sameOvum ? '同卵' : '异卵' });
        }
        // ★★ 2026-10-23：**混合胎**（只有胎数 ≥3、且整胎判成异卵时才掷）——
        //   命中就是「一对同卵 ＋ 其余异卵」；老正文没有这一行 ⇒ 完全不混合 ✓
        let groups = null;
        if (n >= 3 && sameOvum === false) {
            // ★ 第三批：混合胎也先读条目（条目明确不判 ⇒ 不掷，不退回正文 ✗）
            const mxPick = (() => {
                const r = readMixOf(t.key);
                if (r && r.none) return { none: true };
                if (r && r.mixed) return { mixed: r.mixed };
                const o = fetusMixRangeOf(t.key);
                return o ? { mixed: o.mixed } : null;
            })();
            const mxR = (mxPick && !mxPick.none) ? mxPick : null;
            if (mxR) {
                let mv = byUse(/混合/);
                let pickedMix = null;
                if (mv === null) {
                    const a = takeNext();
                    if (a) { mv = a.value; pickedMix = { for: '混合胎判定', ref: a.ref, value: a.value }; }
                }
                const v2 = Number(mv);
                const mixed = Number.isFinite(v2) && v2 >= mxR.mixed[0] && v2 <= mxR.mixed[1];
                if (pickedMix) picked.push({ ...pickedMix, result: mixed ? ('混合（2+' + (n - 2) + '）') : '不混合' });
                if (mixed) {
                    groups = [{ kids: [0, 1], same: true }];
                    for (let i = 2; i < n; i++) groups.push({ kids: [i], same: false });
                }
            }
        }
        if (!groups && sameOvum !== null) {
            groups = (sameOvum === true)
                ? [{ kids: Array.from({ length: n }, (_, i) => i), same: true }]
                : Array.from({ length: n }, (_, i) => ({ kids: [i], same: false }));
        }
        // 掷性别用的分组：sameOvum 认不出（null）时按"各自独立"掷，但**不写进 plan** ✓
        const sexGroups = groups || Array.from({ length: n }, (_, i) => ({ kids: [i], same: false }));
        // ★ 第三批：性别区间 / 胎数 / 单位都从条目走（读不出就用规则正文那份 ✓）
        // ★ 2026-11-07：条目写「不分性别」⇒ {none:true}，孩子不掷性别（史莱姆 / 触手那种 ✓）
        const sexPick = (() => {
            const r = readSexRangesOf(t.key);
            if (r && r.none) return { none: true };
            if (r) return { male: r.male, female: r.female, maleLabel: r.maleLabel, femaleLabel: r.femaleLabel };
            const o = fetusSexRangeOf(t.key);
            return o ? { male: o.male, female: o.female } : null;
        })();
        // ③ 性别：**每个同卵组只掷一颗**（组内照抄），异卵各掷一颗 ✓
        const sexVals = new Array(n).fill(null);
        if (!(sexPick && sexPick.none)) {
            // ★ 2026-11-07：一窝几百上千个时**整批只掷一颗**（随机数池就那么点，
            //   逐枚掷到第几十个就没了，整轮判定会直接放弃 ✗）⇒ 整批同一个倾向 ✓
            if (n > 20) {
                let v = byUse(/整批性别/);
                if (v === null) {
                    const a = takeNext();
                    if (!a) return;                               // 数不够 ⇒ 这轮不判（别判半截 ✗）
                    v = a.value;
                    picked.push({ for: '整批性别倾向', ref: a.ref, value: a.value });
                }
                if (v !== null) sexVals.fill(v);
            } else
            for (const g of sexGroups) {
                if (!g || !Array.isArray(g.kids) || !g.kids.length) continue;
                const reps = g.same ? [g.kids[0]] : g.kids;
                for (const idx0 of reps) {
                    const i = Number(idx0) + 1;
                    let v = byUse(new RegExp('子\\s*' + i + '\\s*性别'));
                    if (v === null) {
                        const a = takeNext();
                        if (!a) return;                           // 数不够 ⇒ 这轮不判（别判半截 ✗）
                        v = a.value;
                        picked.push({ for: '子' + i + '性别', ref: a.ref, value: a.value });
                    }
                    for (const k of g.kids) sexVals[Number(k)] = v;
                }
            }
        }
        // ★ 2026-11-07：孩子种族由插件掷（需求方说模型报的不采信）。
        //   父母同族 ⇒ 不掷；随机数不够 ⇒ 这一轮不掷（保留模型写的那份，别半截判 ✗）
        const racePick = (() => {
            try {
                const locks = getImpregnatorLocks(t.key) || [];
                const father = String(locks[0]?.impregnator || '').trim();
                if (!father) return null;
                let fatherKey = '';
                if (father === userDisplayName() || father === '{{user}}') fatherKey = USER_KEY;
                else fatherKey = String(findTargetByReportedName(father)?.key || '');
                if (!fatherKey) return null;
                const racePool = mixedRacePoolOf(t.key, fatherKey);
                if (!racePool || racePool.length < 2) return null;
                const total = racePool.reduce((s, x) => s + x.weight, 0);
                if (!(total > 0)) return null;
                const need = (() => {
                    let k = 0;
                    for (let i = 0; i < n; i++) if (byUse(new RegExp('子\\s*' + (i + 1) + '\\s*种族')) === null) k++;
                    return k;
                })();
                const avail = (pool && Array.isArray(pool.R)) ? Math.max(0, pool.R.length - taken.size) : 0;
                if (need > avail) return null;                 // 数不够 ⇒ 这一轮不掷种族
                const out = new Array(n).fill('');
                for (let i = 0; i < n; i++) {
                    let v = byUse(new RegExp('子\\s*' + (i + 1) + '\\s*种族'));
                    if (v === null) {
                        const a = takeNext();
                        if (!a) return null;
                        v = a.value;
                        picked.push({ for: '子' + (i + 1) + '种族', ref: a.ref, value: a.value });
                    }
                    let r = ((Math.max(1, Math.min(100, Number(v) || 1)) - 1) / 100) * total;
                    let hit = racePool[racePool.length - 1];
                    for (const it of racePool) { if (r < it.weight) { hit = it; break; } r -= it.weight; }
                    out[i] = String(hit?.entry?.name || '');
                }
                return out;
            } catch { return null; }
        })();
        const plan = makeFetusPlan(t.key, countVal, sexVals, ovumVal, groups, {
            count: n, sexR: sexPick, ovR, unit: readUnitOf(t.key).unit,
            // ★ 2026-11-07：没逐胎写种族时，默认填这一族的名字（蜂的卡不该写「人类」✗）
            raceDefault: (() => { try { return String(codexEntryOf(t.key)?.name || '').trim(); } catch { return ''; } })(),
        });
        if (!plan) return;
        if (racePick) {
            plan.races = racePick;
            // 同卵组内：种族也必须一样（同一个基因组 ✓）
            for (const g of plan.groups || []) {
                if (!g || !g.same || !Array.isArray(g.kids) || g.kids.length < 2) continue;
                const first = Number(g.kids[0]);
                for (const k of g.kids.slice(1)) plan.races[Number(k)] = plan.races[first];
            }
        }
        setFetusPlanOf(t.key, plan);
        // ★ 影子比对：只报不拦（同一个差异只报一次 ✓）
        try { shadowLog(t.key); } catch { /* 忽略 */ }
        // ★★ 同卵组 ⇒ 把组内逐胎锁定并到组里第一个（同卵不可能异父 ✓）；
        //   混合胎只合并那一对，其余异卵各留各的 ✓
        const hasSameGroup = (() => {
            try { return (plan.groups || []).some((g) => g && g.same && Array.isArray(g.kids) && g.kids.length > 1); }
            catch { return false; }
        })();
        if (hasSameGroup) {
            try { collapseLocksForSameOvum(t.key); } catch { /* 并不掉也不影响胎数/性别 ✓ */ }
        }
        if (picked.length) {
            try { recordUsage(used.concat(picked.map((x) => ({ ...x, by: 'plugin' })))); }
            catch { /* 记不上不影响判定 ✓ */ }
        }
        const mixedNow = (!plan.sameOvum) && hasSameGroup;
        console.log('[Bodycord] 胎数判定（插件掷）：' + (displayName(t) || t.key)
            + ' → ' + plan.count + ' 胎 · 性别 ' + plan.sexes.join('/')
            + (plan.sameOvum === true ? ' · 同卵' : (mixedNow ? ' · 混合（一对同卵）' : '')));
    } catch (e) { console.warn('[Bodycord] 胎数/性别判定失败', e); }
}

/**
 * ★ 2026-11-08 产后恢复：这一次分娩该恢复几天。
 *
 * 三层取值（跟图鉴其他数值同一个口径）：个人单独调 > 绑定条目 > 全局默认。
 * 全局默认那三档（轻松 42 / 现实 42-180 / 自定义）在 `settings.js` 的 `postpartumDefaultRange()`。
 * @returns {{days:number, lo:number, hi:number}}
 */
function postpartumDaysToRoll(key) {
    let lo = null, hi = null;
    try {
        const v = codexValueOf(key, 'postpartum');
        const val = v && v.value ? v.value : null;
        if (val && (val.min != null || val.max != null)) {
            const a = Number(val.min), b = Number(val.max);
            lo = Number.isFinite(a) ? a : (Number.isFinite(b) ? b : null);
            hi = Number.isFinite(b) ? b : lo;
        }
    } catch { /* 读不到就退回全局默认 */ }
    if (lo === null || hi === null) {
        const g = (() => { try { return postpartumDefaultRange(); } catch { return { min: 42, max: 42 }; } })();
        lo = g.min; hi = g.max;
    }
    let a = Math.max(0, Math.round(Number(lo) || 0));
    let b = Math.max(0, Math.round(Number(hi) || 0));
    if (a > b) { const t0 = a; a = b; b = t0; }
    const span = b - a;
    const days = a + (span > 0 ? Math.floor(Math.random() * (span + 1)) : 0);
    return { days, lo: a, hi: b };
}

/**
 * 孩子出生那一刻（胎生分娩 / 体内孵化产卵）⇒ 决定要不要进产后恢复。
 *
 * 三个门槛（2026-11-08 拍板）：
 *   ① 这个对象**有周期**（无月经那一档没有可恢复的东西 ⇒ 不进）
 *   ② 这一次不是「体外孵化破壳」（那一路走的是待孵，不占子宫）
 *   ③ 已经在恢复期里的不重来（天数只掷一次 ✓）
 */
function birthRecoveryHook(key, date) {
    try {
        const k = String(key || '');
        if (!k) return;
        // ★ 总开关关着 ⇒ 不走这一段（分娩那轮照旧拨回第 1 天，跟以前一样 ✓）
        if (settings().postpartumOn === false) return;
        if (periodModeOf(k) === 'amenorrhea') return;
        if (inPostpartumOf(k)) return;
        const roll = postpartumDaysToRoll(k);
        const d = String(date || '').trim() || String(currentDate() || '');
        if (!d) return;
        startPostpartumFor(k, d, roll.days);
    } catch (e) { console.warn('[Bodycord] 进入产后恢复失败', e); }
}

/**
 * ★★ 时间型周期结算的判据 ——
 *    插件自己决定"这个对象这个周期该结算了没有"，不再等 AI 报事件。
 *
 * 只判**时间型**这两条（事件型仍由 AI 报：来月经 / 分娩 / 妊娠终止）：
 *   A 到点：当前周期日**超过周期长度**（走完一个周期 ⇒ 新周期从第 1 天起）
 *      ⚠️ 2026-11-01 改：以前是「排卵日 + 10」，那个数比周期长度小几格 ⇒
 *         黄体期还没走完就结算、结算完把周期日拨回第 1 天，日子永远停在第 1 天 ✗
 *      ⚠️ 周期长度读**身体补丁**那一行（按对象 / 按种族 ✓），不读模型报的数
 *   B 超期：距上次结算日期 > 一个周期长（读 `lastSettleDate`，插件自己维护的那个 ✓）
 *
 * 跳过（跟模块【结算】那几条口径一致）：
 *   · 已怀孕 ⇒ 交给事件型（分娩 / 妊娠终止）
 *   · 无月经档 ⇒ 没有周期，压根没有"结算"这回事（模块原文：这一档没有周期可等 ✓）
 *   · 已受精待着床、着床完成日还没到 ⇒ 继续等（模块原文："跳过周期结算，继续等着床完成"）
 *   · 这一轮已经由 AI 报事件结算过 ⇒ 不重复（调用方用 `settledThisRound` 拦 ✓）
 *
 * @returns {{due:boolean, why:string, reason:string}} reason = 归档原因
 */
export function timeSettleDue(t) {
    const key = String(t?.key || '');
    if (!key) return { due: false, why: '没有对象键', reason: '' };
    if (isPregnant(t)) return { due: false, why: '已怀孕', reason: '' };
    // 无月经档：没有周期 ⇒ 不结算（那一档的受孕账按轮走，见无月经那条口径 ✓）
    try { if (isNoCycleMode(periodModeOf(key))) return { due: false, why: '无月经档（没有周期）', reason: '' }; } catch { /* 读不到就照常判 */ }
    // ★ 2026-11-08 产后恢复：恢复期内周期是冻结的 ⇒ 不结算
    //   （不拦的话到点会以为"该来月经了"，把恢复期冲掉 ✗）
    try { if (inPostpartumOf(key)) return { due: false, why: '产后恢复期内（周期暂停）', reason: '' }; } catch { /* 读不到就照常判 */ }
    let day = 0;
    try { day = Number(cycleDayNow(key)) || 0; } catch { /* 读不到 */ }
    if (!day) return { due: false, why: '读不到周期日', reason: '' };
    let ovu = 14, cycleLen = 28;
    try {
        const p = bodyCycleParamsOf(key) || {};
        ovu = Number(p.ovu) || 14;
        cycleLen = Number(p.cycle) || 28;
    } catch { /* 读不到就用默认 */ }
    // 已受精待着床：着床完成日还没到 ⇒ 先不结算（模块定的口径 ✓）
    let j = null;
    try { j = getOvuJudgment(key); } catch { /* 读不到就照常判 */ }
    if (j && j.passed === true && j.implantDays) {
        const done = ovu + Number(j.implantDays);
        if (Number.isFinite(done) && day < done) return { due: false, why: '已受精待着床（还没到完成日）', reason: '' };
    }
    // A 到点：走完一个周期（超过周期长度）
    if (day > cycleLen) {
        // 受精失败过 ⇒ 归档原因写「受精失败结算」；受精成功过 ⇒ 交给 settleCycle 派生成「着床失败」
        const reason = (j && j.passed === false) ? '受精失败结算' : '新周期开始';
        return { due: true, why: '到点（走完一个周期）', reason };
    }
    // B 超期
    let last = '';
    try { last = String(state().targets?.[key]?.lastSettleDate || ''); } catch { /* 忽略 */ }
    if (last) {
        let back = null;
        try { back = diffDays(last, currentDate()); } catch { back = null; }
        if (back !== null && back > cycleLen) return { due: true, why: '距上次结算超过一个周期', reason: '新周期开始' };
    }
    return { due: false, why: '还没到结算点', reason: '' };
}

/**
 * ★★ 手动「往前补 N 天」之后，**当场把该算的账算掉**。
 *
 * 为什么光改日期不够：周期日是**按剧情日期算的**（自动跟上 ✓），可孕期状态和时间型结算
 *   是**在推演里**才落账的 ⇒ 补完天不跑这一趟，面板上还是旧读数
 *   （"补了 30 天，怎么月经还没来 / 还没着床" ✗）。
 *
 * ⇒ 这里按**和推演相同的顺序**跑三件事（顺序就是防线，别调换 ✗）：
 *     ① `syncPregnancyState` 先切孕期 —— 到点该着床的如果先结算，会被当成"着床失败"清账 ✗
 *     ② 时间型结算：`timeSettleDue` → `settleCycle`（该来月经的来月经、该分娩的分娩）
 *     ③ 受精判定：`judgeCycleFor`（补的天数跨过了受孕窗口 ⇒ 这一笔当场记上）
 * ⚠️ 这里**不发明任何新规则**：用的全是推演里那几个函数、同一套判据 ✓
 * ⚠️ 跟推演的差别只有一处：推演里"AI 报了新的上次月经日"会抢锚点，这里**没有 AI 报告**，
 *   所以结算后一律把周期拨回第 1 天（锚在今天）—— 与推演里那个"AI 没报"的分支一致 ✓
 *
 * @returns {{date:string, settled:Array<{name:string,why:string,reason:string}>, judged:string[]}}
 */
export function settleAfterTimeShift() {
    const out = { date: '', settled: [], judged: [] };
    let roster = [];
    try { roster = trackingRoster(); } catch { roster = []; }

    // ⓪ 跨过了着床日的，先把着床判定掷出来（否则下一步会拿着「还没判」直接切孕 ✗）
    for (const t of roster) { try { settleImplantFor(t); } catch { /* 忽略 */ } }
    // ① 再切孕期状态（顺序是唯一防线，见上面那段说明）
    for (const t of roster) { try { syncPregnancyState(t.key); } catch { /* 忽略 */ } }
    // ①.5 ★ 2026-11-06（第五批）：卵生那两段也在这一步推进（产卵 → 待孵 / 破壳 → 建档）
    //   ⚠️ 必须排在时间型结算前面：产卵之后就不是孕期了，结算按"周期"那一套走 ✓
    for (const t of roster) { try { syncEggStates(t.key, { floor: safeLastMessageIndex(), onBirth: birthRecoveryHook }); } catch { /* 忽略 */ } }

    // ② 时间型结算
    const settled = new Set();
    for (const t of roster) {
        const k = String(t?.key || '');
        if (!k || settled.has(k)) continue;
        // ★ 2026-11-08 产后恢复：恢复日过了先交接（见推演那段同一句说明 ✓）
        try { handOverPostpartum(k); } catch { /* 交接不了就照原样 */ }
        let due = { due: false, why: '', reason: '' };
        try { due = timeSettleDue(t); } catch (e) { console.warn('[Bodycord] 补时间后结算判据失败', e); }
        if (!due.due) continue;
        try {
            // ★ 2026-11-01：结算后按**周期长度折回**，不再写死第 1 天
            // ★ 2026-11-13（2.7 第二批）：折回＋掷长度收进 `beginCycleAfterSettle`
            //   （跨过好几段时每一段各掷一次，不是拿一个值套三段 ✓）
            const _dNow = Number(cycleDayNow(k)) || 1;
            const _nx = beginCycleAfterSettle(k, _dNow);
            const r = settleCycle(settings().cycleSettleMode || 'reset', due.reason, { pregnant: false, target: k, cycles: _nx.cycles });
            if (currentDate()) setCycleDayOf(k, _nx.day, currentDate());
            settled.add(k);
            out.settled.push({
                name: displayName(t) || k,
                why: String(due.why || ''),
                reason: String(r?.reason || due.reason || ''),
            });
            console.log('[Bodycord] 补时间后时间型周期结算（' + (displayName(t) || k) + '）：'
                + due.why + ' ⇒ ' + (r?.reason || due.reason));
        } catch (e) { console.warn('[Bodycord] 补时间后时间型结算失败', e); }
    }

    // ③ 受精判定（刚结算过周期的对象跳过，跟推演里同一条守卫 ✓）
    for (const t of roster) {
        const k = String(t?.key || '');
        if (!k || settled.has(k)) continue;
        try {
            // ★ 2026-11-08 产后恢复：恢复期没有窗口 ⇒ 走「这一轮判一次」那条（和推演一致 ✓）
            let _pp = false;
            try { _pp = inPostpartumOf(k); } catch { _pp = false; }
            const j = _pp ? judgeAmenorrheaFor(t) : judgeCycleFor(t, [], []);
            if (j?.judged) out.judged.push(displayName(t) || k);
        } catch (e) { console.warn('[Bodycord] 补时间后受精判定失败', e); }
    }

    try { out.date = currentDate(); } catch { /* 忽略 */ }
    try { commit(); } catch { /* 忽略 */ }
    return out;
}

/**
 * ★★ 手动「往过去退 N 天」之后的对齐。
 *
 * 跟 `settleAfterTimeShift()` 的分别：**这里不结算、不判定** ——
 *   时间往回走不该**生出新账**（该来月经 / 该着床那些是"时间到了"才会发生的事 ✓）。
 * 只做一件事：把每个对象的**孕期状态**按退回去之后的新日期重新对一次
 *   （`syncPregnancyState` 是幂等的，到点没到点各归各位 ✓）。
 * @returns {{date:string}}
 */
export function syncAfterTimeBack() {
    let roster = [];
    try { roster = trackingRoster(); } catch { roster = []; }
    for (const t of roster) { try { syncPregnancyState(t.key); } catch { /* 忽略 */ } }
    let date = '';
    try { date = currentDate(); } catch { /* 忽略 */ }
    try { commit(); } catch { /* 忽略 */ }
    return { date };
}

/**
 * 发给插件 API 的名单（推演范围开关）：
 *   · all（默认）⇒ 全部追踪对象
 *   · present    ⇒ 只发**最近两楼正文里提到**的对象（本人永远带上）
 * ⚠️ 只影响**发给模型的那份**；插件自己的时间推进（周期日 / 孕周 / 存活期 / 受精判定）
 *   仍然按完整名单跑 —— 名单可以裁，时间不能停 ✓
 * ⚠️ 一个人都没提到时退回完整名单（宁可多花 token，也别把一整轮推演变成空的 ✗）
 */
function promptRosterOf(roster) {
    try {
        if (String(settings()?.judge?.scope || 'all') !== 'present') return roster;
        const chat = getChat() || [];
        const txt = chat.slice(-2).map((m) => String(m?.mes || '')).join('\n');
        if (!txt.trim()) return roster;
        const hit = (roster || []).filter((t) => {
            if (!t) return false;
            if (t.isUser) return true;
            const names = [displayName(t), t.name].filter(Boolean);
            try {
                const al = identOf(t.key)?.aliases;
                if (al) names.push(...String(al).split(/[,，、\s]+/));
            } catch { /* 读不到别名就算了 */ }
            return names.some((n) => {
                const s = String(n || '').trim();
                return s.length >= 2 && txt.includes(s);
            });
        });
        return hit.length ? hit : roster;
    } catch { return roster; }
}

// ★★ 2026-10-23（需求方要"查看发给插件 API 的具体提示词"）——
//   只放**内存**里：一次推演的提示词动辄几万字，写进聊天存档会把存档撑大、
//   而且需求方要看的是"刚才那一趟到底发了什么"，重开页面就没了也合理 ✓
let _lastPrompt = null;
/** ★ 2026-11-09：这一趟推的是哪一楼（补推＝那一楼；平时＝最后一个正文层） */
let _judgeFloorNow = null;
/** 最近一次推给插件 API 的提示词（`{ts, floor, chatKey, text}`；还没推过 ⇒ null） */
export function lastJudgePrompt() { return _lastPrompt; }

/**
 * ★ 2026-11-09：这一笔里写着"做了几回"（认 `count` 的数字或中文数字；认不出 ⇒ 1）。
 *
 * 为什么要它：正文 / 旁白里常常只有一句"一共四次"，模型会把合计写进 count 甚至只写进
 *   note ⇒ 一次内射按一笔记就等于把另外三笔丢了 ✗（需求方报过：说好四次、累计只涨了 8%）
 * ⚠️ 上限 20：真的报了个离谱的大数时，宁可记 20 笔也别把账本撑爆（会打印日志，不静默）
 */
const CN_COUNT_DIGITS = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };

function cnCountOf(t) {
    const s = String(t || '').trim();
    if (!s) return NaN;
    if (/^\d+$/.test(s)) return Number(s);
    if (s.length === 1) return CN_COUNT_DIGITS[s] ?? NaN;
    if (s[0] === '十') return 10 + (CN_COUNT_DIGITS[s[1]] ?? 0);
    if (s[1] === '十') return (CN_COUNT_DIGITS[s[0]] ?? 0) * 10 + (CN_COUNT_DIGITS[s[2]] ?? 0);
    return NaN;
}

export function sexTimesOf(ev) {
    try {
        const raw = String(ev?.count ?? '').trim();
        const n = cnCountOf((raw.match(/[\d一二两三四五六七八九十]+/) || [''])[0]);
        if (Number.isFinite(n) && n >= 1) return Math.min(20, Math.round(n));
    } catch { /* 认不出按一笔 */ }
    return 1;
}

/**
 * 这一楼现在点「推演这一楼」会不会被手改保护拦下（只判断，不改任何东西）。
 * 判据跟 runJudge() 里那段手改保护同一条：这一楼有候选记录、检查点正是这一楼的，
 *   而且玩家在它算完之后手改过。
 * 给界面用：先问玩家"保留手改不重算"还是"重推这一楼"，别只弹一句指路的提示。
 * @param {{floor?:number|null}} [opts] 传了 floor（补推 / 指定楼层）⇒ 那条路本来就不拦
 * @returns {{floor:number, editSeq:number, candSeq:number}|null}
 */
export function manualEditHoldInfo({ floor = null } = {}) {
    try {
        if (floor !== null && floor !== undefined && floor !== '') return null;
        const judgeFloor = safeLastMessageIndex();
        if (!(judgeFloor >= 0)) return null;
        const judgeHash = hashText(lastMessageText(null));
        if (!judgeHash) return null;
        const cpNow = checkpointInfo();
        const editSeq = manualEditSeq();
        const candNow = getFloorCandidate(judgeFloor, judgeHash);
        if (cpNow && cpNow.floor === judgeFloor && candNow
            && editSeq > 0 && editSeq > (Number(candNow.seq) || 0)) {
            return { floor: judgeFloor, editSeq, candSeq: Number(candNow.seq) || 0 };
        }
    } catch { /* 判不出来按不会拦处理，后面照常走 */ }
    return null;
}

/**
 * 跑一次状态推演
 * @param {object} [opts]
 * @param {boolean} [opts.manualRecompute] 玩家在手改保护那一步明确选了「重推这一楼」⇒ 放过手改保护、真的重算（手改层照旧套回去）
 * @returns {Promise<{ok:boolean, error?:string, updated?:string[], usage?:object|null, raw?:string, log?:string}>}
 */
export async function runJudge({ signal = null, force = false, rejudge = [], allowNoSystemFloor = false, floor = null, manualRecompute = false } = {}) {
    const s = settings();
    if (!s.enabled) return { ok: false, error: '插件总开关是关的' };

    // ★★ 补推（2026-10-21）：**指定某一楼**来推（楼层那颗「补推这一楼」走这条路）——
    //   场景：写完一层忘了推演，直接生成了下一层 ⇒ 那一层永远没有自己的记录。
    //   规矩（需求方定的，别加戏）：补哪层就把快照写哪层，前后楼层一律不动，
    //   不做连锁重推、不挂"待重推"标记 —— 状态本来就是连续的 ✓
    //   ⚠️ 补推**不走检查点回滚**（见下面 `hasBackfill` 那一段）：检查点记的是"最后一楼之前"，
    //     拿它回滚会把整份账退到别处 ⇒ 补推只在现在这份账上往上叠 ✓
    const backfillFloor = (floor === null || floor === undefined || floor === '')
        ? null : Math.round(Number(floor));
    const hasBackfill = Number.isFinite(backfillFloor) && backfillFloor >= 0;

    // ★★ **没有系统层的时候应该禁止推演** ——
    //   推演是拿**最新那一楼的正文**当输入的。最新那楼要是玩家自己发的话（AI 还没回，
    //   也就是"这一楼还没有正文"），推也推不出东西，还会把快照落在**用户层**上 ✗
    //   （界面上的症状就是"用户层冒出个本楼状态" ⇒ 从源头掐掉，不是只把界面藏起来 ✓）
    //   ⚠️ 放在最前面（在 roster / 取数 / 回滚之前）⇒ 什么都不碰、也一次接口都不发 ✓
    //   ★ 2026-10-16（既然重推历史楼层，就别限制）：
    //     时光机里那颗「重推这一楼」走 `allowNoSystemFloor: true` ⇒ 放行 ✓
    //     （快照落点已经在 `safeLastMessageIndex()` 里改成"最后一个正文层"⇒ 不会记在玩家那条发言上 ✓）
    //   ★ 2026-10-21：指定了楼层（补推）⇒ 改成查**那一楼**有没有正文 ✓
    if (hasBackfill) {
        const bm = (() => { try { return getChat()?.[backfillFloor]; } catch { return null; } })();
        if (!bm || bm.is_user || !String(bm.mes || '').trim()) {
            return { ok: false, blocked: true, error: '这一楼没有正文（或者是你自己发的那一楼），没法推演' };
        }
    } else if (!hasSystemFloor() && !allowNoSystemFloor) {
        return { ok: false, blocked: true, error: '这一楼还是你自己的发言，没有正文。等角色回一层再推演' };
    }

    // ★ 「按新设定重判」的名单 ——
    //   只影响**这一轮**的提示词（见 rejudgeBlock），不落盘 ✓
    const rejudgeKeys = Array.isArray(rejudge) ? rejudge.filter(Boolean) : [];

    let roster = trackingRoster();
    if (!roster.length) {
        return { ok: false, error: '没有追踪对象，请先在设置里选好追踪模式' };
    }

    // ★★ 换聊天守卫（第一处）：开跑前记下"这一次是给哪个聊天算的"。
    //   中途换了聊天 ⇒ 下面所有 `state()` 读写的都是**另一个聊天** ⇒ 一个字都不许写 ✗
    //   ⚠️ 不在这里"再比一次 chatKeyNow()"：两次调用之间**没有 await**
    //      ⇒ 恒相等、永远不触发（死检查 ✗）；真正起作用的是
    //      下面第二处（buildPresetText / 世界书 await 之后）和第三处（拿到结果之后）✓
    const runChatKey = chatKeyNow();

    // ★★ 回滚检查点 + 候选记录
    //   ⇒ ① 这条候选**算过** ⇒ 直接读它自己的记录恢复（零调用、不烧 token）✓
    //     ② 没算过 ⇒ 回到"这一楼之前"的底座再算一次，然后把结果存成这条候选的记录 ✓
    //     ③ 手动点「推演」= force ⇒ 忽略记录、强制重算，覆盖它那份记录 ✓
    //
    // ⚠️⚠️ 酒馆里**两条路完全不同**，别混：
    //   ① **重新生成**（消息上的 ↻ 那个按钮，`Generate('regenerate')`）：
    //      script.js 的 Generate 里**先把最后一楼删掉**（`chat.length = chat.length - 1`
    //      ＋ `MESSAGE_DELETED`）再生成一条新的 ⇒ **旧正文没了**，候选记录也随之作废、直接删 ✓
    //   ② **备选回复**（左右箭头，或往右滑过头 ⇒ `Generate('swipe')`）：
    //      script.js 的 saveReply 里走 `type === 'swipe'` 那一支（`swipes.length++`）⇒
    //      **旧的原样留着**，每一份记录都留着 ✓
    //   ⇒ 判据不是"猜"，而是酒馆给的事件：**只有重新生成才发 MESSAGE_DELETED**（见 index.js）✓
    const judgeFloor = hasBackfill ? backfillFloor : safeLastMessageIndex();
    // ★ 2026-11-09：这一趟推的是哪一楼 —— 受精判定的"本周期只判一次"要按它判
    //   （重推**更早**的楼层 = 用户明确要把那一楼重算，旧结论不作数 ✓）
    _judgeFloorNow = Number.isFinite(judgeFloor) ? judgeFloor : null;
    const judgeSwipe = currentSwipeId(hasBackfill ? judgeFloor : null);
    const judgeHash = hashText(lastMessageText(hasBackfill ? judgeFloor : null));

    // ★★ 2026-11-15（反馈复查：手改数值之后，同一楼再推会把改动冲掉）——
    //   复查：同一楼重推会先 `restoreCheckpoint()` 整份回滚到「这一楼之前」，
    //   而那一份是玩家**手改之前**的状态 ⇒ 数值 / 痕迹 / 周期日 / 剧情日期 / 设的孕
    //   全被静默冲掉，界面看着就是"改了也白改" ✗（项目红线：任何数据都不许吞）
    //   ⇒ 判据：这一楼**已经算成功过**（有它的候选记录）＋ 之后玩家亲手改过 ＋ 不是"重判"
    //      ⇒ 不回滚、不重算，保留玩家改完的这一份（改数值那边已经把面板文字同步过了）
    //   ⚠️ 正文换了（指纹变了）/ 点了「按新设定重判」/ 补推 ⇒ 照常重算 ✓
    if (!hasBackfill && !rejudgeKeys.length && !manualRecompute) {
        try {
            const cpNow = checkpointInfo();
            const editSeq = manualEditSeq();
            const candNow = (judgeFloor >= 0 && judgeHash) ? getFloorCandidate(judgeFloor, judgeHash) : null;
            // ⚠️ 比的是「候选记录的顺序号」：那一份的时间点 ＝ **这一楼算完**。
            //   手改在它之后 ⇒ 现在这份状态才是最新的；
            //   手改在它之前（比如上一趟刚重算完）⇒ 走下面的常规路线 ✓
            if (cpNow && cpNow.floor === judgeFloor && candNow
                && editSeq > 0 && editSeq > (Number(candNow.seq) || 0)) {
                refreshRaw({ force: true });
                try { syncLastFloorSnapshot(); } catch { /* 忽略 */ }
                commit();
                console.log('[Bodycord] 这一楼你手改过：保留你改的那份（不回滚、也不重算）');
                return {
                    ok: true, keptManual: true, floor: judgeFloor, updated: [], missed: [],
                    log: '（这一楼你手改过：保留了你的改法，没有重算）',
                };
            }
        } catch (e) { console.warn('[Bodycord] 手改保护检查失败', e); }
    }

    // ① 这一条候选已经算过 ⇒ 读记录，走人（一次调用都不发）
    //   ⚠️ 带重判名单时**不许走这条捷径**：读出来的记录正是"按旧设定算的那份" ✗
    if (!hasBackfill && !force && !rejudgeKeys.length && !manualRecompute && judgeFloor >= 0 && judgeHash) {
        try {
            const cand = getFloorCandidate(judgeFloor, judgeHash);
            if (cand) {
                // ★ 2026-11-15：记录是**手改之前**存的那份 ⇒ 直接套回去就是把玩家的改动冲掉 ✗
                //   （典型：改完数值刷新页面 / 切回聊天，自动推演走这条捷径）
                if (manualEditSeq() > (Number(cand.seq) || 0)) {
                    refreshRaw({ force: true });
                    commit();
                    console.log('[Bodycord] 这条候选的记录是手改之前的，保留玩家改过的这一份');
                    return {
                        ok: true, cached: true, keptManual: true, floor: judgeFloor, updated: [], missed: [],
                        log: '（保留了玩家手改过的那一份，没有拿旧记录盖回去）',
                    };
                }
                restoreCandidate(judgeFloor, judgeHash);
                refreshRaw({ force: true });
                console.log('[Bodycord] 这条候选回复已经算过了，直接读记录（不调接口）');
                return { ok: true, cached: true, floor: judgeFloor, updated: [], missed: [], log: '（这条候选已经算过了，直接读记录）' };
            }
        } catch (e) { console.warn('[Bodycord] 读候选记录失败', e); }
    }

    // ② 没算过 ⇒ 从"这一楼之前"开始（同一楼先回滚，换了楼就记一份新底座）
    //   ★ 回滚之前先抓一份"玩家现在看到的现场"——
    //     这次请求要是失败 / 被取消，就把它套回去，别让数字自己往回退 ✓
    const beforeRun = (() => { try { return captureStateData(); } catch { return null; } })();
    // ★ 补推**不碰检查点 / 候选记录** ——
    //   那两个记的是"最后一楼之前那份状态"，是给「重推最后一楼」用的。
    //   补推要是把它们改掉，玩家就再也回不到最后一楼之前了 ✗ ⇒ 整段跳过 ✓
    //   （回滚点另说：补推开跑时自己那一楼也要留一份，见下面 else 那段 ✓）
    if (!hasBackfill) {
        try {
            const cp = checkpointInfo();
            if (cp && cp.floor === judgeFloor) {
                // ★ 2026-11-15：回滚是**整份套用** ⇒ 先把玩家的手改层抄下来、回滚完再套回去，
                //   否则「换了正文再推」会把手改过的几格静默冲掉（项目红线：不许吞数据）✓
                const manualOv = (() => { try { return captureManualOverlay(); } catch { return null; } })();
                const back = restoreCheckpoint();
                if (manualOv) { try { restoreManualOverlay(manualOv); } catch { /* 忽略 */ } }
                if (back !== null) {
                    console.log('[Bodycord] 这一楼换了内容，已回滚到它之前的状态（楼层 ' + back + '）');
                    // 删楼作废了那一楼的回滚点；这一楼重新算出来之后要再记一份，
                    // 否则新推出来的这一楼在时光机里退不回去。
                    try { rememberRollbackPoint(judgeFloor, judgeSwipe); } catch { /* 忽略 */ }
                }
                // ★★ 2026-10-23（需求方报：刚着床内视图就有胚胎 —— 追下去挖出来的洞）——
                //   `restoreCheckpoint()` 走的是「整份套用状态」，它会把 `targets` 换成
                //   解析出来的**新对象** ⇒ 手里这份 `roster` 全成了旧引用。
                //   之后拿旧对象写标记（比如切孕时打的「这一轮先不判胎儿」）会写丢：
                //   实测上一轮那个标记一直留在存档里没被消费，害得胎儿判定多跳一轮 ✗
                //   ⇒ 套用之后**按 key 重新取一份名单**，后面一律用它 ✓
                try { roster = trackingRoster(); } catch { /* 取不到就沿用旧的（至少不会更糟） */ }
            } else if (judgeFloor >= 0) {
                setCheckpoint(judgeFloor, judgeSwipe);
            }
        } catch (e) { console.warn('[Bodycord] 回滚检查点处理失败', e); }
    } else if (judgeFloor >= 0) {
        // ★★ 2026-11-18：指定楼层（补推 / 时光机历史重推）也要留一份回滚点 ——
        //   以前整段跳过 ⇒ 补推出来的记录在时光机里**永远灰着**（最新那条也退不回去 ✗）。
        //   现在能记：补推入口收紧到"刚好欠着的那一层"，时光机那条路开跑前已经整套退回去 ⇒
        //   此刻这份账就是"这一楼之前" ✓
        //   ⚠️ 只记回滚点，**不碰** checkpoint / 候选记录（那两样是最后一楼的底座，
        //      补推动它们会让下一次正常推演从错的地方起算 ✗）
        try { rememberRollbackPoint(judgeFloor, judgeSwipe); }
        catch (e) { console.warn('[Bodycord] 补推记回滚点失败', e); }
    }

    const pool = acquirePool();
    const presetText = await buildPresetText();

    // ★★ 换聊天守卫（第二处）：上面 `buildPresetText()` 有 await ⇒ 回来时聊天可能已经换了
    //   （那时读到的名单 / 预设都不是这一次的）⇒ 比一次，换了就到此为止（**一个数都没动** ✓）
    if (chatKeyNow() !== runChatKey) {
        console.log('[Bodycord] 推演中途换聊天了，这次结果作废（一个字都不写）');
        return { ok: false, cancelled: true, error: '中途换了聊天，这次推演作废', log: '' };
    }

    // ★ 孕期状态是**插件的账** ⇒ 发提示词之前先按最新进度同步一次。
    //   为什么要在发之前：着床完成日到了就这一轮切成已孕 ⇒ 这一轮的【上一轮状态】里
    //   AI 就能看到 Is_Pregnant = true，于是它**这一轮**就做胎数 / 性别判定（不晚一轮 ✓）。
    //   ⚠️ 排在 `beforeRun` 抓现场**之后**：这一趟失败 / 被取消时会被还原，不留半截状态 ✓
    // ★★ 2026-10-23：**着床判定也挪到这里**（原来排在回包之后）——
    //   不挪的话，着床那一轮发提示词时这个对象还没被标成已孕 ⇒「血脉遗传特质」那段永远晚一轮，
    //   和胎数 / 性别（着床那一轮才写进 d6）差一轮，跟契约写的"着床完成即触发一次"不符 ✗
    //   顺序跟回包那段一致：先掷着床、再切孕（反过来会拿着"还没判"直接切孕 ✗）
    // ★ 撤销之后的那次"冻结"到这里解开：**只有真推演能把它切回来**（需求方自己点的推演 ✓）
    try { if (state().conceiveHold === true) delete state().conceiveHold; } catch { /* 忽略 */ }
    // 正式推演开跑 ⇒ 不再是"刚退到某一楼之前"那份账了（时光机下次要重推就得重新退 ✓）
    try { delete state().lastRollbackFloor; } catch { /* 忽略 */ }
    // ★★ 2026-10-23：这一轮**真的发生了**哪些事件（受精 / 着床 / 分娩）——
    //   模型会在回包里的 achievement 数组里提前写这几条（它按正文能看出日子跨过了），
    //   插件最后按**真掷出来的结果**筛：没发生的那条丢掉（不写错成就 ✓）
    const evAch = { fertilize: new Set(), conceive: new Set(), birth: new Set() };
    const pregPre = new Map();
    try { for (const t of roster) pregPre.set(String(t?.key || ''), isPregnant(t)); } catch { /* 忽略 */ }
    try {
        for (const t of roster) { try { settleImplantFor(t); } catch { /* 单个失败不影响别人 */ } }
    } catch (e) { console.warn('[Bodycord] 发提示词前着床判定失败', e); }
    try {
        for (const t of roster) syncPregnancyState(t.key);
    } catch (e) { console.warn('[Bodycord] 发提示词前同步孕期状态失败', e); }
    // ★ 2026-11-06（第五批）：卵生到日子的也先推进（产卵 → 待孵 / 破壳 → 建档）——
    //   排在发提示词前，这一轮的【上一轮状态】里就是「待孵」而不是还在"怀着" ✓
    try {
        for (const t of roster) {
            const k = String(t?.key || '');
            if (!k) continue;
            const r = syncEggStates(k, { floor: judgeFloor, round: (state().snapshots || []).length + 1, onBirth: birthRecoveryHook });
            if (r && r.hatched) evAch.birth.add(k);
        }
    } catch (e) { console.warn('[Bodycord] 发提示词前同步卵生状态失败', e); }
    // 发提示词前就切孕了的对象也算这一轮的「着床完成」事件 ✓
    try {
        for (const t of roster) {
            const k = String(t?.key || '');
            if (!k) continue;
            if (pregPre.get(k) === false && isPregnant(t)) evAch.conceive.add(k);
        }
    } catch { /* 忽略 */ }
    // ★ 把**发提示词前就已经确认**的事件写进提示词，让模型在这一个回包里就写好成就 ✓
    const knownEventsText = (() => {
        try {
            const lines = [];
            const seen = new Set();
            for (const k of evAch.conceive) {
                const t = state().targets?.[k];
                let date = '';
                try { date = String(getOvuJudgment(k)?.doneDate || '').trim(); } catch { date = ''; }
                lines.push('- 着床完成：' + (displayName(t) || k) + (date ? '（' + date + '）' : ''));
                seen.add(k);
            }
            // ★★ 2026-10-23（需求方报：着床成功还是不跳成就）——
            //   模型看到"着床判定还没掷"就一直等，不肯先写那条成就。
            //   ⇒ 发提示词前**从这一楼正文里认日期**：已经到/过了着床判定日，就直接告诉它
            //     "这一轮就是着床揭晓日，先按成功写一条"；猜错也无妨 —— 回包后按真掷结果筛 ✓
            try {
                const txt = (() => { try { return lastMessageText(judgeFloor); } catch { return ''; } })();
                const ds = datesInText(txt);
                const lastDate = ds.length ? ds[ds.length - 1] : '';
                if (lastDate) {
                    for (const t of roster) {
                        const k = String(t?.key || '');
                        if (!k || seen.has(k)) continue;
                        const j = (() => { try { return getOvuJudgment(k); } catch { return null; } })();
                        if (!j || j.passed !== true || !j.implantDays) continue;
                        if (j.implantPassed === true || j.implantPassed === false) continue;
                        const done = String(j.doneDate || '').trim();
                        if (!done) continue;
                        const d = diffDays(done, lastDate);
                        if (d === null || d < 0) continue;
                        lines.push('- 着床完成：' + (displayName(t) || k)
                            + '（受精之后第 ' + Number(j.implantDays) + ' 天，这一楼正文已经到/过了那天）');
                        seen.add(k);
                    }
                }
            } catch { /* 认不出日期就算了 */ }
            if (!lines.length) return '';
            return '【本轮插件已确认的事件（请各写一条成就）】\n' + lines.join('\n')
                + '\n这些事件的 type 写「着床完成」；名字、依据、吐槽按成就规则写。'
                + '\n写的是结果，不是"到了某天"：名字写怀孕 / 着床成功这类，吐槽也按已经怀上了写。'
                + '\n不许写「判定日」「等着」「等待」「结果还没出」「还得掷骰子」这类还没出结果的话，系统回包后会真掷，没成这条会丢掉，不用你替它担心。'
                + '\n这条只用于成就；本轮的状态字段仍按系统给的那份写，不要提前写怀孕。';
        } catch { return ''; }
    })();

    // ★★ 2026-10-23：切孕之后**当场重算 d2** ——
    //   否则这一轮喂给模型的【上一轮状态】里，累计受孕率那行还写着「已受精，待着床」，
    //   模型这一轮的计算说明就照着写"待着床、不影响着床进程"，可面板那格已经变成已孕 ⇒
    //   同一屏两句话打架（需求方截的就是这个）✗
    //   ⚠️ 这里只补 d2（口径由插件算）；玩家手填过的不动（isProfileFieldFixed）✓
    try {
        for (const t of roster) {
            if (!t || !t.key) continue;
            if (!t.profile || typeof t.profile !== 'object') t.profile = {};
            if (isProfileFieldFixed(t.key, 'd2')) continue;
            const d2 = fertilityRateTextOf(t.key);
            if (d2) t.profile.d2 = d2;
        }
    } catch (e) { console.warn('[Bodycord] 发提示词前重算 d2 失败', e); }

    // ★ 遗传判定那一轮：临时把世界书 ＋ 用户角色设定带上（不改需求方的开关存值）
    const heritageWi = heritageAutoRoundNow(roster);
    // ★★ 2026-10-24（构建 -97）：这一轮**真的把血脉遗传卡发出去**的是谁 ——
    //   判「这一胎判过没有」不再拿 d6 里的字反推，只认"这一轮发没发卡"（见 upsertTargetResult）✓
    //   判据跟门控同一条（heritage_once ⇒ heritageDue）；模块没开就没人收到卡，不能算"发过" ✗
    //   ⚠️ 名单必须跟**真正发给模型的那份**一致（推演范围裁过时就是裁过的），
    //     否则名单外那个人会被记成"发了没写" ✗（2026-10-24 复查抓到的）
    const promptRoster = promptRosterOf(roster);
    const heritageAskedKeys = (() => {
        const out = new Set();
        try {
            if (!moduleActive('heritage', promptRoster)) return out;
            for (const t of promptRoster) {
                try {
                    if (t?.key && isPregnant(t) && heritageDue(t)) out.add(String(t.key));
                } catch { /* 单个失败不影响别人 */ }
            }
        } catch { /* 忽略 */ }
        return out;
    })();
    // ★ 推演**必须带**世界书。
    //   正常路直接用酒馆这一轮注入的那批（跟主 API 同一份设定）；
    //   没有快照（手动点推演 / 还没生成过）时它会现场只读扫一遍补上 ✓
    // ★ 2026-11-06（第七批）：遗传判定那一轮按「编辑…」里勾的来（五类各管各的）；
    //   默认勾用户角色设定 ＋ 两边绑定的条目，不整本铺开 ✓
    let wiText = '';
    try {
        let bounds = [];
        let sources = {};
        // ★ 2026-11-09（需求方提的：给对象绑一段角色描述）——
        //   按**在场对象**各带各的那张卡（跟绑定条目一样只看在场，不在场的一个字不发 ✓）
        //   常驻跟「带角色卡的角色描述」那颗开关；遗传那一轮跟「角色绑定的角色描述」那格 ✓
        let cardDescs = [];
        if (heritageWi) {
            const hs = wiHeritageSources();
            // 遗传这一轮要发谁：这一轮真要判遗传的那几个（受孕方）
            const dueKeys = promptRoster.filter((t) => {
                try { return t?.key && isPregnant(t) && heritageDue(t); } catch { return false; }
            }).map((t) => String(t.key));
            // ★ 2026-11-06 晚：绑定条目在「编辑…」里也有独立一格，勾了才带
            if (hs.bind) {
                bounds = (() => { try { return heritageBoundsOfMany(dueKeys); } catch { return []; } })();
            }
            if (hs.bindDesc && dueKeys.length) {
                try {
                    const objs = dueKeys.map((k) => state().targets?.[k]).filter(Boolean);
                    cardDescs = cardDescsOfTargets(objs);
                } catch { cardDescs = []; }
            }
            sources = {
                charBook: hs.charBook, globalBook: hs.globalBook, desc: hs.desc,
                bindDesc: hs.bindDesc, persona: hs.persona,
            };
        } else if (wiBindOn()) {
            try { bounds = boundsOfTargets(promptRoster); } catch { bounds = []; }
        }
        if (!heritageWi) {
            try { cardDescs = cardDescsOfTargets(promptRoster); } catch { cardDescs = []; }
        }
        const wiOpts = {};
        if (heritageWi) wiOpts.sources = sources;
        if (bounds.length) wiOpts.bounds = bounds;
        if (cardDescs.length) wiOpts.cardDescs = cardDescs;
        wiText = await prepareWorldInfoForJudge(wiOpts);
    } catch (e) { console.warn('[Bodycord] 取世界书失败', e); }
    if (heritageWi) console.log('[Bodycord] 遗传判定这一轮：临时带上世界书与用户角色设定（不改开关）');

    // ★★ 换聊天守卫（第三处）：`prepareWorldInfoForJudge()` 也有 await ⇒ 再比一次 ✓
    if (chatKeyNow() !== runChatKey) {
        console.log('[Bodycord] 推演中途换聊天了，这次结果作废（一个字都不写）');
        return { ok: false, cancelled: true, error: '中途换了聊天，这次推演作废', log: '' };
    }

    // ★ 推演范围：只发"最近两楼提到的人"时，**发给模型的**那份名单在这里裁；
    //   插件自己的时间推进仍然用完整 roster（名单可以裁，时间不能停 ✓）
    const messages = buildJudgeMessages(promptRoster, pool, presetText, rejudgeKeys, wiText, knownEventsText,
        // ★ 2026-10-23（需求方报：重推上一层用的是当前这一层的正文）——
        //   补推时正文**只看到目标楼层为止**；不传的话就从聊天末尾取（就是那个 bug）✗
        hasBackfill ? backfillFloor : null);
    const log = messages.map(m => `===== ${m.role} =====\n${m.content}`).join('\n\n');
    // ★ 2026-10-24（需求方要求）：天赋的强度不给模型看 —— 在**发出去的提示词**里剔，
    //   面板那份 raw 一个字不动（serialize 那边绝对不能剔，否则面板也看不见了 ✗）
    try {
        for (const m of messages) {
            if (typeof m?.content === 'string') {
                m.content = m.content.replace(/[，,]\s*强度\s*[:：][^，,；;）)\n]*/g, '');
            }
        }
    } catch { /* 忽略 */ }
    // ★★ 2026-10-24（需求方：还是没写遗传）——
    //   正常遗传那一轮只靠模块正文，模型会偷懒写「显性：无」；这里加一条硬性要求，
    //   跟「当场重判」同一个口径：**有外貌就必须写**，不许写无 ✓
    if (heritageWi) {
        const sysMsg = messages.find((m) => m?.role === 'system');
        if (sysMsg) {
            sysMsg.content += '\n\n【本轮必须写遗传特质】这一轮要判血脉遗传：只要任一方设定里写了外貌（发色、瞳色、发型、脸型、五官等），显性外貌必须写，不能写「无」，项数按系统给的来源（随一方 1-2 项，两边各取 2-3 项），来源词不要写进显性那一格；显性只写出生就带着的外观（发色、瞳色、肤质、脸型、耳型、体型倾向、种族特征），后天形成的痕迹、装束饰品、职业标识不写；同一个部位只写一种状态；眼睛这一族词（虹膜、瞳孔、眼白、眼眸、眼神、眼睛）整段只允许一次描述，同色写一个颜色、异瞳写成「异瞳：左…、右…」一个整体，不许拆成两句；隐性只写血脉、体质，没有才留空；职业、身份、训练出来的能力归天赋，不能因为“属于职业”就跳过；只有双方完全没有任何可继承特质，才写「本次无遗传特质」。写完检查：d6 每个子项都要有显性（除非双方确实都没有外貌）。多胎时每个孩子各写一组，异卵之间不得整套相同（同卵只在组内一致，以该组第一个孩子为准）。天赋那一格按系统给的档位只写内容，不许写档位名，也不要把程度、强弱、起点写进这句；直接写那项能力本身，不要写成「从受孕方继承…」这种来源句式；开头词可以是身份词（职业、头衔、组织身份）、天赋词（天生的才能，血脉/种族/体质带来的）、能力词（练出来的技艺、战斗技巧、感知或耐受）里的任意一类，后面必须接一句具体能做什么，两段之间用冒号隔开（不要把占位用的方括号写进值里），只有名词标签不算写完；内容里不许出现亲代的名字、也不许跟亲代比高低（比谁强是「强度」那一格的事）；也不要一口气堆一串本领，一项写透；不许照抄设定的字，有一串四五个字以上是原样搬来的就重写，改写只有转译（在这孩子身上怎么使出来）、组合（两项合成一个整体效果）、加条件（什么情形用得上）三种；判断"对不对得上"按三条：来源只能是设定里写过的具体条目（不许推）、把这一项放到这个孩子身上看还成不成立（没尾巴就写不了用尾巴缠、卵生就没有怀胎耐受）、写成"能做什么"不写身份名词；只写程度（像「仅继承部分特质」「尚未成体系」）不算写完；d6 里的「强度：」一般不用你写，只有「两边的天赋都拿到」那一档要你写三种形态之一（同源加强＝超过父母双方／并列继承＝起点高于亲代／混合变异＝两样揉成一个新方向比原来宽）；这一档不是把双方所有能力都写进去，而是从双方设定里挑真正能继承、跟这个孩子对得上的那几项（数量按设定来，别硬凑也别写死一项）；三格分工：职业、身份、训练出来的东西归天赋，血脉、体质归隐性携带；显性写完数一遍（随一方最多 2 项、两边各取最多 3 项），同一个部位只写一种说法（头发＝发色加发型算一个部位）；所有外貌都写在「显性：」后面，不要写到致孕方后面；天赋的用途只能来自设定，设定没写能做什么就只写最直接的用法；多胎每写完一胎跟前几胎逐字比，连续 6 个字以上相同就重写。';
            // ★ 2026-10-24（需求方：角色卡描述没信息 / 开了角色卡世界书）：正常遗传轮也把
            //   双方设定 + 卡内嵌书带上（短请求里已经有；正常轮以前只有世界书，没有卡设定）✓
            try {
                const wantDesc = wiHeritageSources().desc !== false;
                const bits = roster
                    .filter((t) => { try { return isPregnant(t); } catch { return false; } })
                    .map((t) => coupleSettingsText(t, { desc: wantDesc }))
                    .filter(Boolean);
                if (bits.length) sysMsg.content += '\n\n【双方设定（本轮遗传用）】\n' + bits.join('\n');
            } catch { /* 忽略 */ }
            // ★ 2026-10-24：天赋判定 —— 插件这边掷好，模型只按档位写句子
            //   （跟胎数 / 性别同一规矩：随机与查表归插件，模型只负责把结果写成话 ✓）
            // ⚠️ `hasBulk` 必须声明在 try **外面**：下面那个整批提示块在 try 之后还要用它 ✗
            let hasBulk = false;
            try {
                const lines = [];
                const domLines = [];
                let form = 0;
                for (const t of roster) {
                    if (!t || !t.key) continue;
                    let due = false;
                    try { due = isPregnant(t) && heritageDue(t); } catch { due = false; }
                    if (!due) continue;
                    // ★ 显性来源（骰子决定从哪边取长相，治"几个孩子写成同一套"）
                    try {
                        const dom = rollDominantSrcFor(t.key);
                        for (const g of dom?.groups || []) {
                            const who = (g.kids || []).map((i) => `子${Number(i) + 1}`).join('、') || '整批';
                            if (g.bulk) hasBulk = true;
                            domLines.push(`- ${who}${g.same ? '（同卵）' : ''}：掷出 ${g.roll}，${g.mode}`);
                            const used = (getLastUsage() || []).slice();
                            used.push({ for: '显性来源判定', value: g.roll, result: g.mode, by: 'plugin' });
                            recordUsage(used);
                        }
                    } catch { /* 记不上不影响 */ }
                    const tal = rollTalentFor(t.key);
                    if (!tal) continue;
                    if (!form && tal.form) form = tal.form;
                    for (const g of tal.groups || []) {
                        const who = (g.kids || []).map((i) => `子${Number(i) + 1}`).join('、') || '整批';
                        if (g.bulk) hasBulk = true;
                        lines.push(`- ${who}${g.same ? '（同卵）' : ''}：掷出 ${g.roll}，结果是「${g.tier}」`);
                        try {
                            // ⚠️ `recordUsage()` 是整体赋值 ⇒ 读 → push → 写回
                            const used = (getLastUsage() || []).slice();
                            used.push({ for: '天赋判定', value: g.roll, result: g.tier, by: 'plugin' });
                            recordUsage(used);
                        } catch { /* 记不上不影响判定 */ }
                    }
                }
                if (domLines.length) {
                    sysMsg.content += '\n\n【本轮显性来源（插件已经掷好，照它写）】\n' + domLines.join('\n')
                        + '\n主要随受孕方：从受孕方的外貌设定里挑，致孕方那项只做点缀；主要随致孕方反过来；两边各取：两边各至少一项，拼成这个孩子自己的样子。'
                        + '\n项数：随一方写 1-2 项，两边各取写 2-3 项。';
                }
                if (lines.length) {
                    sysMsg.content += '\n\n【本轮天赋判定（插件已经掷好，照它写）】\n' + lines.join('\n')
                        + `\n形态骰：${form || 1}。两边标签不同时用它：1 混合变异，2 并列继承；两边标签相同时是「同源加强」，这颗数不用管。`
                        + '\n把结果写进每个孩子 d6 括号里的「天赋：」那一格：写成完整一句话，说这个孩子实际拿到什么；不许写档位名，不许加括号后缀，不许改系统给的数。';
                }
            } catch (e) { console.warn('[Bodycord] 天赋判定掷骰失败', e); }
            // ★ 2026-10-24：卵群这类没有逐胎的，只能整批写一句（别逐枚分）
            if (hasBulk) {
                try {
                    sysMsg.content += '\n\n【这一批没有逐胎】天赋与显性来源都按整批写，写一句整体描述（这批偏向哪边、拿到什么档位），不要逐枚分。';
                } catch { /* 忽略 */ }
            }
        }
    }
    // 留一份给「查看提示词」用（内存；失败 / 取消也留着，正好能看当时发了什么 ✓）
    try { _lastPrompt = { ts: Date.now(), floor: judgeFloor, chatKey: runChatKey, text: messages.map(m => `===== ${m.role} =====\n${m.content}`).join('\n\n') }; } catch { /* 忽略 */ }
    if (rejudgeKeys.length) console.log('[Bodycord] 本轮带重判许可：' + rejudgeKeys.join('、'));

    const r = await chatCompletion(messages, { jsonMode: currentApi().jsonMode !== false, signal });
    // ★ 把这一趟的**原始回包**留一份（不管成没成）—— 「推演状态」那个弹窗里能看能复制。
    //   为什么输出这么多 / 命中 0%时，这是唯一的证据来源 ✓
    //   ⚠️ 同样守换聊天：这次的结果不属于新聊天，别把上一份现场塞进去 ✗
    try {
        if (r && r.text && chatKeyNow() === runChatKey) setLastJudgeRaw(r.text, { ok: !!r.ok });
    } catch (e) { console.warn('[Bodycord] 留原始回包失败', e); }
    if (!r.ok) {
        // ★ 用户自己取消了（楼层上那颗按钮）⇒ 不是失败，别记"上次推演失败"、也别弹错误 ✓
        if (r.cancelled) {
            // ★★ 被别人抢掉了（自动跑着的时候用户点了手动推演）⇒ **一个字都不许写** ✓
            //   接手的那次已经在改状态了，这里再套一份旧数据回去就是把它盖掉 ✗
            //   （中断自动推演，按照手动的来）
            if (isSuperseded(signal)) {
                console.log('[Bodycord] 这次推演被后来的那次接管了，什么都不写');
                return { ok: false, cancelled: true, superseded: true, error: '已被后来的推演接管', log };
            }
            // ★ 真·用户取消 ⇒ 把现场还原成他刚才看到的那一份（别让数字往回退 ✗）
            //   ⚠️ 但换了聊天就不许写：`beforeRun` 是**旧聊天**的深拷贝，套进新聊天
            //      ＝把别人的现场写进来；成功路径早有守卫，
            //      失败 / 取消 / JSON 不合法这三条路以前一条都没有 ✗）
            if (chatKeyNow() !== runChatKey) {
                console.log('[Bodycord] 取消时已经换了聊天，旧现场不往新聊天里写');
            } else {
                try { restoreStateData(beforeRun); } catch (e) { console.warn('[Bodycord] 还原推演前状态失败', e); }
            }
            return { ok: false, cancelled: true, error: '已取消', log };
        }
        // ★ 失败 ⇒ 同样把现场还原回去：
        //   上面已经回滚到"这一楼之前"了，不还原的话玩家会看到数字**自己往回退** ✗
        //   ⚠️ 换了聊天就不许写：`beforeRun` 与 `lastRun` 都属于**旧那个聊天** ✗
        if (chatKeyNow() !== runChatKey) {
            console.log('[Bodycord] 失败时已经换了聊天，旧现场与失败记录都不往新聊天里写');
        } else {
            try { restoreStateData(beforeRun); } catch (e) { console.warn('[Bodycord] 还原推演前状态失败', e); }
            state().lastRun = { ts: Date.now(), ok: false, error: r.error };
            commit();
        }
        // ★ 2026-11-14：写一句「可能的原因」交给调用方，红弹窗里补在报错后面
        //   （调用方是唯一出口：提示只许弹一次，见 judge-queue 那套"谁发起谁提示"✓）
        //   完整原文照旧进「上次推演日志」，这里不截断、也不吞 ✓
        const hint = failureHint({ error: r.error, raw: r.text });
        return { ok: false, error: r.error, hint, log };
    }

    const json = extractJson(r.text);
    // 明明是 4 号的精子，记录写成了 3 号 21:40——
    //   根因：内射**先记账、后推日期** ⇒ 记账那一刻拿到的是旧日期 / 旧钟点 ✗
    //   ⇒ 在这里（记账之前）先把"这一轮结束时的剧情日期 / 钟点"算出来，
    //     传给 `recordInsemination` 当那一笔的时间戳 ✓
    //   ⚠️ 只算、不写状态：真正的日期推进仍由下面那段统一做（一处真相 ✓）
    const ledgerWhen = (() => {
        try {
            // ⚠️ 这几个键住在**每个 target 的 vars 里**（不是顶层 json.vars）⇒ 三个地方都要看 ✓
            const first = Array.isArray(json?.targets) ? json.targets[0] : null;
            const pickV = (k) => {
                const cand = [json?.[k], json?.vars?.[k], first?.vars?.[k], first?.[k]];
                for (const v of cand) if (v != null && String(v).trim() !== '') return String(v).trim();
                return '';
            };
            const cur = currentDate();
            const rep = pickV('Story_Date');
            let date = '';
            if (rep && !/^（/.test(rep)) {
                const dd = cur ? diffDays(cur, rep) : null;
                // 报的日期比现在晚（或还没定过）⇒ 这一轮就落在那天
                date = (!cur || dd === null || dd > 0) ? rep : (cur || '');
            } else {
                const dp = Number(pickV('Story_Days_Passed'));
                if (cur && Number.isFinite(dp) && dp > 0) date = addDays(cur, dp);
            }
            return { date: date || '', clk: pickV('Story_Time') };
        } catch { return { date: '', clk: '' }; }
    })();
    if (!json || !Array.isArray(json.targets)) {
        // ★ 模型没按契约返回也算"这次没算成" ⇒ 一样把现场还原回去（不然也是数字往回退 ✗）
        //   ⚠️ 同样要先比聊天（旧聊天的现场 / 失败记录不许写进新聊天 ✗）
        if (chatKeyNow() !== runChatKey) {
            console.log('[Bodycord] 返回不合契约时已经换了聊天，旧现场与失败记录都不往新聊天里写');
        } else {
            try { restoreStateData(beforeRun); } catch (e) { console.warn('[Bodycord] 还原推演前状态失败', e); }
            state().lastRun = { ts: Date.now(), ok: false, error: '模型没有返回预期的 JSON' };
            commit();
        }
        return {
            ok: false,
            error: '模型没有返回预期的 JSON（可以到「设置 → 推演日志」看看原文）',
            hint: failureHint({ error: '模型没有返回预期的 JSON', raw: r.text }),
            raw: r.text, log,
        };
    }

    // ★★ 换聊天守卫（第三处，最关键的一处）：模型这一趟可能等了几十秒 ⇒
    //   期间玩家完全可能切到别的聊天去。下面的循环会**整份覆盖状态、追加快照、
    //   记孩子、记内射**——全部落进"当时那个聊天"里 ✗ ⇒ 一定要在动手前比一次。
    //   （这是最后一道闸：走到这里结果已经拿到了，但一个字节都不许写进去 ✓）
    if (chatKeyNow() !== runChatKey) {
        console.log('[Bodycord] 推演拿到结果时已经换了聊天，整份结果丢弃（一个字都不写）');
        return { ok: false, cancelled: true, superseded: true, error: '拿到结果时已经换了聊天，这次作废', log };
    }

    const updated = [];
    // ★ 涩涩成就：这里只**收集**，落库要等日期那一段跑完（成就带剧情日期，得拿最新的那份 ✓）
    const achNew = [];

    // ★★ 孩子：出生那一轮要用的「胎儿卡」必须**先抄下来** ✗
    //   为什么：下面 `upsertTargetResult(item)` 会拿这一轮的报告**整个替换** profile
    //   （`t.profile = res.profile`），而"报出生"那一轮的 d6 已经是"无 / 已出生"了
    //   ⇒ 晚一步读就**拿不到孩子的性别 / 种族 / 遗传能力** ✗（静默丢数据，最难查）
    //   ⇒ 在循环开头把每个对象的 d6 抄一份（只抄这一个字段，很便宜 ✓）
    const d6Before = {};
    try {
        for (const [k, tt] of Object.entries(state().targets || {})) {
            d6Before[k] = tt?.profile?.d6 || '';
        }
    } catch (e) { console.warn('[Bodycord] 抄胎儿卡失败', e); }

    // ★★ 「本轮剧情过了几天」是**整个世界**的事实（跟剧情日期一样，不分对象）——
    //   预扫一遍取最大，供两处消费方共用：
    //   ① 每个对象的「过夜 / 痕迹衰减」（这一个数够不够它判，见 normalizeDaysPassed）
    //   ② 下面「日期」那一段（推进剧情日期）
    //   ⚠️ 为什么不分对象各读各的：模型经常**只填在其中一个人那一栏**
    //     （日期那一段早就按"谁填了用谁的"处理 ⇒ 这里也必须同一个口径），
    //     否则会出现"日期往前走了、另一个人的痕迹却没消" ✗
    const daysPassedNow = (() => {
        try {
            const nums = (json.targets || [])
                .filter(x => x && typeof x === 'object')
                .map((x) => {
                    const vv = (x.vars && typeof x.vars === 'object') ? x.vars.Story_Days_Passed : undefined;
                    const v = (vv !== undefined) ? vv : x.Story_Days_Passed;
                    return normalizeDaysPassed(v);
                });
            return nums.length ? Math.max(...nums) : 0;
        } catch { return 0; }
    })();

    // ★★ AI 报的取用要**先落库**，插件的掷骰再往后叠 ✓
    //   为什么不能等循环走完再写：`recordUsage()` 是**整体赋值**（不是追加），
    //   而下面「精子存活 / 受精判定 / 着床」都是"读 lastUsed + push + 写回" ⇒
    //   放最后等于把插件这一轮自己掷的那几颗全抹掉（骰子面板对不上账 ✗）。
    //   放这里还顺带修掉同轮撞号：`judgment.js` 取池子时会排除 lastUsed，
    //   先记 AI 用掉的 R 号，插件就不会再取到同一个 ✓
    // ★ **这里只照收、不做校验** —— 校验放在界面那侧
    //   （`ui-dice.js` 拿 `usageMatchesPool()` 和当前池子逐条比，对不上的标出来）。
    //   为什么不在这儿拦：这一趟还要把插件自己掷的那几颗 push 进来，
    //   在这儿判会把它们一起卷进来 ✗；而且**只提示不拦**更合适
    //   （模型报得可疑时，该让玩家看见，而不是让这一轮静默失败 ✓）
    // ★★ 值**不用模型写**了：它只报"用了哪个编号"，值由插件按编号去池子里查
    //   （见 `dice.js` 的 `fillUsageValues`；池子本来就是插件发的 ✓）
    recordUsage(fillUsageValues(Array.isArray(json.rollsUsed) ? json.rollsUsed : []));

    // ★ 剧情报回来的「上次月经日」先收在这儿（**按对象** ✓），
    //   等下面"日期"那一段跑完（当前日期定下来）再落账 ——
    //   不然按旧日期反推，会差出"这一轮剧情走过的天数" ✗
    const cycleStarts = new Map();
    // ★★ 2026-11-01：这一轮开始前，每个人身上那格「上次月经日」是多少 ——
    //   必须在 `upsertTargetResult` **之前**抄下来：它会把 t.vars 整份换成这一轮报的，
    //   之后再读就永远"跟上一轮一样"，那条守卫一次都没生效过 ✗
    //   （所以剧情报了月经日也挪不动锚点，日子只能停在系统自己的初始值上 ✓）
    const prevCycleStart = new Map();
    try {
        for (const [k, v] of Object.entries(state().targets || {})) {
            prevCycleStart.set(String(k), String(v?.vars?.Cycle_Start_Date ?? '').trim());
        }
    } catch { /* 读不到就当没有上一轮的值 ✓ */ }
    // ★ 这一轮 AI 报的「候选致孕方名单」按对象收着 —— 只在账本攒不出来时兜底用（见 judgeCycleFor）
    const aiCand = new Map();
    // ★★ 2026-10-28（d5 晚一轮）—— 把模型这一轮报的 d5 半截留着。
    //   `upsertTargetResult` 里拼 d5 时，这一轮的 awareness_event 还没写进去 ⇒
    //   拼出来的只有旧状态；等事件写完再按**这一轮报的半截**重拼一次，才是这一轮该有的值 ✓
    const aiD5 = new Map();
    // ★ 这一轮**已经结算过周期**的对象（剧情报了「新周期开始 / 已分娩 / 受精失败结算」）——
    //   它们不该再补做受精判定：账本已经被结算清掉或归档了，而且剧情那边已经按"未受孕"往下走了
    //   ⇒ 判出来一个"受精成功"会和正文打架 ✗（时间跳跃一轮跨过窗口和周期边界时会踩到）
    const settledThisRound = new Set();
    // ★ 记下"这一轮是**哪个事件**结算的" —— 事件型结算之后要把周期日
    //   拨回第 1 天（那件事以前是 AI 按 `Time_Scale` 的重置说明做的，现在归插件 ✓）
    const settledEvent = new Map();

    for (const item of json.targets) {
        // ★ 2026-10-17：把"这次推演落在哪一楼"传下去 —— 近期性行为清单靠它做到
        //   「每一楼只留一条、重推同一楼就替换那一条」（只替换 ✓）
        //   ★ 2026-11-15：必须传**这一趟推的那一楼**（`judgeFloor`），不是"最后一个正文层"——
        //     补推老楼层时两者不一样，传错会把替换落到错误的楼层上（那楼的记录被误删 / 这一楼没替换 ✗）
        const t = upsertTargetResult(item, {
            floor: Number.isFinite(judgeFloor) ? judgeFloor : safeLastMessageIndex(),
            heritageAsked: heritageAskedKeys,
        });
        // ★ 2026-11-09（B 方案）：这里**不再**自动替需求方记临时映射了。
        //   以前判出来的种族图鉴里没有，就自己挑"最像的一条"借走数值和正文 ——
        //   需求方既不知道、借错了也看不见 ✗
        //   ⇒ 现在只让这一轮照常记下种族名；要不要借某一族的数据，需求方在图鉴页点一下确认 ✓
        //   （名字对不上的那一族照旧走「种族目录」那一支，不会默认当人类 ✓）
        // ★ 2026-10-28：把模型这一轮报的 d5 半截留到「判定后重算」那一步用（见上面 aiD5 的说明）
        try { if (t) aiD5.set(String(t.key), String(item?.profile?.d5 || '')); } catch { /* 忽略 */ }
        if (t) updated.push(displayName(t) || t.key);
        // ★ 受孕体质档：推演按角色设定报一个档，
        //   插件把档记在**那个对象自己**身上（卵子质量那一档）。
        //   · 只管 NPC（本人那份身体补丁在全局设置里，这一期不动 ✓）
        //   · 玩家手改过 ⇒ 只记档不写值（手改锁 ✓）
        //   · 定过档就不在契约里再问 ⇒ 通常一个对象只写一次 ✓
        try { if (t) applyFertilityTierReport(t.key, item?.vars?.fertility_tier); }
        catch (e) { console.warn('[Bodycord] 写受孕体质档失败', e); }
        // ★ 2026-11-13（第六批）：精子致孕力与存活两档同样记在**这个对象自己**身上。
        //   · 只管 NPC（本人那份在设置里自己选 ✓）
        //   · 已经有个人值 ⇒ 一律不覆盖（玩家优先 ✓）
        try { if (t) applySpermPowerTierReport(t.key, item?.vars?.sperm_power_tier); }
        catch (e) { console.warn('[Bodycord] 写精子致孕力档失败', e); }
        try {
            if (t) {
                applyLifeTierReport(t.key, 'sperm', item?.vars?.sperm_life_tier);
                applyLifeTierReport(t.key, 'egg', item?.vars?.egg_life_tier);
            }
        } catch (e) { console.warn('[Bodycord] 写存活档失败', e); }
        // ★ A3：察觉档位（A~E）＋「剧情强制提前」也在这儿收 ——
        //   档位只问一次（之后由插件按设置里那张表算怀疑/确认）；
        //   强制提前是**只有剧情知道的事实**，记下来之后只前进不后退 ✓
        // ★ 剧情明确给了怀孕结论的，先采信（怀了直接认；没怀要到着床日之后才认 ✓）
        try { if (t) applyPregnancyVerdict(t, item); }
        catch (e) { console.warn('[Bodycord] 采信怀孕结论失败', e); }
        try { if (t) applyAwarenessTierReport(t.key, item?.vars?.awareness_tier); }
        catch (e) { console.warn('[Bodycord] 写察觉档位失败', e); }
        try { if (t) applyAwarenessEventReport(t.key, item?.vars?.awareness_event); }
        catch (e) { console.warn('[Bodycord] 记剧情强制提前失败', e); }
        // ★ 这个对象报的「上次月经日」——契约里它在 **vars 里**（不在根层 ✓）。
        //   只有剧情确实交代了才有值；留空 / 括号说明都算"没交代" ✓
        try {
            if (t) {
                const raw = String(item?.vars?.Cycle_Start_Date ?? item?.Cycle_Start_Date ?? '').trim();
                // ★ 2026-10-26：跟上一轮存着的一样 ⇒ 那是照抄，不是剧情新交代的
                //   （照单全收的话，旧档带进来的 2012 日期会把周期日一路算成 3548 ✗）
                // ★ 2026-11-01：跟**这一轮开始前**存着的那个比（不是跟刚替换完的比 ✗）
                const prevRaw = prevCycleStart.get(String(t.key)) || '';
                // ★ 跟我们自己算出来的那个一样 ⇒ 没有新信息，不动锚点 ✓
                const ours = String(cycleStartDateOf(t.key) || '').trim();
                if (raw && raw !== prevRaw && raw !== ours && !/^（/.test(raw)) cycleStarts.set(t.key, raw);
            }
        } catch { /* 忽略 */ }

        // ★ 涩涩成就**不在这儿收**：它跟对象无关，模型写在顶层 achievements 里，
        //   下面落库那一段统一按「关于谁」认人（见 collectReportedAchievements）✓

        // ★ 顺手记一份「这次判官报了什么」给面板的「推演记录」用。
        //   只留精简版（note / judgment / traces / cot），不带整份 profile —— 那太大了。
        //   ⚠️ 这里存的 `cot` **只是给推演记录/面板看的**，**不再回喂**（见 prevStateBlock ✓）——
        //     它是"一次性的草稿"，存着是为了让玩家能查：它为什么这么判，不是拿来当上下文的 ✓
        //   存下来之后，「推演记录」那一页就能看见它每轮是怎么推的（排查全靠这个 ✓）
        // ★★ 「本轮是否过夜」不再单独问 AI —— 这件事它同一轮已经报过了
        //   （`Story_Days_Passed`：过夜 = 1、三天后 = 3），再问一遍就是同一件事写两处。
        //   用的是**世界那一个数**（预扫出来的 `daysPassedNow`）：跟"日期往前走"同一个来源，
        //   所以不会出现"日期走了、痕迹没消"；一轮里大家也一起消 ✓
        const overnightNow = daysPassedNow >= 1;
        // ★ 2026-10-16：这一轮敏感带「哪个部位加了几次」——由**插件**按增量表自己算
        //   （不信模型报的数），下面跟报告一起存下来、进快照给界面看 ✓
        //   ⚠️ 必须先算好再传进去：`setLastJudgeReport` 那个对象字面量里塞箭头函数会让
        //      units 里那把"抓字段名"的守卫解析不出来（它按 `})` 收尾 ✗ 我第一版就红了）
        let zonesDeltaNow = '';
        try { zonesDeltaNow = zonesStimSummary(item?.zones?.stim); } catch { zonesDeltaNow = ''; }
        // ★★ 2026-10-16（是不是有点不对劲儿）：模型有时把 `judgment`
        //   报成**数组包一层**（`"judgment": [{"impregnatorCandidates": []}]`，而契约要的是对象）——
        //   原来直接读 `item.judgment.impregnatorCandidates` ⇒ 数组上取不到这个属性 ⇒
        //   **候选名单被静默丢掉**（真有多候选的那一轮就少一路兜底 ✗）⇒ 这里先归一化再往下用 ✓
        const jdNorm = (() => {
            const j = item?.judgment;
            if (Array.isArray(j)) return j.find((x) => x && typeof x === 'object') || null;
            return (j && typeof j === 'object') ? j : null;
        })();
        try {
            if (t) {
                setLastJudgeReport({
                    name: displayName(t) || t.key,
                    sub: t?.profile?.sub || '',
                    note: typeof item.note === 'string' ? item.note : '',
                    cot: typeof item.cot === 'string' ? item.cot : '',
                    zonesDelta: zonesDeltaNow,
                    judgment: jdNorm,
                    traces: (item.traces && typeof item.traces === 'object') ? {
                        new: item.traces.new ?? null,
                        overnight: overnightNow,
                        intervention: item.traces.intervention ?? null,
                    } : null,
                }, t.key);   // ★ 按对象存（推演记录也要按人分 ✓）
            }
        } catch (e) { console.warn('[Bodycord] 记录判官报告失败', e); }
        // ★ 这一轮它报的候选致孕方名单（一层数组）—— 受精判定的兜底来源之一 ✓
        try {
            if (t) {
                aiCand.set(t.key, Array.isArray(jdNorm?.impregnatorCandidates)
                    ? jdNorm.impregnatorCandidates : []);
            }
        } catch { /* 忽略 */ }
        // 身体痕迹由插件托管：AI 只报告「新增 / 是否过夜 / 干预手段」，
        // 衰减和残留由存进痕迹表的数据算，它不用再"取自上一轮面板"。
        // ★★ 模块总开关关着 ⇒ 就算模型硬报了痕迹也不记（玩家没开这个功能 ⇒ 别偷偷攒数据 ✗）
        // ★★ 过夜衰减**不在这里做**：这里只收「新增 / 干预」。
        //   衰减统一由下面「痕迹按剧情日期走」那一段（`tracesDecayedOn` 锚点）推进 ——
        //   原来把衰减挂在这条报告上，模型某轮没提痕迹、或把日期填进 Story_Date
        //   （契约要求这时天数填 0），痕迹就永远不消（"身体痕迹不会消退" ✗）
        try {
            if (t && traceModOn() && item?.traces && typeof item.traces === 'object') {
                const snap = state().snapshots || [];
                applyTraceReport({ ...item.traces, overnight: overnightNow, nights: 0 }, {
                    key: t.key,
                    round: snap.length + 1,
                    sub: t?.profile?.sub || '',
                });
            }
        } catch (e) { console.warn('[Bodycord] 记录身体痕迹失败', e); }
        // ★ 周期边界：规则变体在这里换挡
        //   AI 报一个事件，插件据此 ①把「待生效模式」提升为「生效模式」
        //   ②归档旧的锁定与事件 ③按新模式结算
        //   理由：这是规则相关的东西，随时切换不对劲 → 所以不立刻切，卡在周期边界切 ✓
        try {
            const ev = String(item?.Cycle_Event || '').trim();
            let birthByClutch = false;
            let birthWhen = '';
            if (/新周期开始|已分娩|受精失败结算|妊娠终止/.test(ev)) {
                // ★★ 孩子：**出生**那一刻把孩子落库 ✓
                //   数据全从现成的地方拿：上一轮的胎儿卡（性别 / 种族 / 显隐性）
                //   ＋ 逐胎锁定（另一个亲代）＋ 本轮的剧情日期 ✓ **不加任何契约字段** ✓
                //   ⚠️ 时机：必须在 `settleCycle` **之前**（它会把这一段的记录归档 / 清账 ✓）
                //   ⚠️ 去重交给 `addChildren`（同一次分娩重复推演不会多记 ✓）
                if (/已分娩/.test(ev)) {
                    try {
                        // ★ 2026-11-06（第五批）：卵生那一窝**破壳＝出生**。
                        //   不在孕期、名下还有没破壳的窝 ⇒ 这一句「已分娩」说的是破壳，
                        //   按故事给的日期把那一窝收进孩子账本（`d6` 这时候是「无」，指望不上 ✓）
                        const _pregNow = (t?.vars?.Is_Pregnant === true) || /^true$/i.test(String(t?.vars?.Is_Pregnant || ''));
                        const _when = String(item?.vars?.Story_Date || state().fictionDate || '').trim();
                        let handledByClutch = false;
                        if (!_pregNow) {
                            let act = [];
                            try { act = activeClutchesOf(t?.key || ''); } catch { act = []; }
                            if (act.length) {
                                const born = hatchClutchesNow(t?.key || '', {
                                    date: _when,
                                    floor: safeLastMessageIndex(),
                                    round: (state().snapshots || []).length + 1,
                                });
                                if (born.length) console.log('[Bodycord] 记下了 ' + born.length + ' 个孩子（破壳）');
                                handledByClutch = true;
                            }
                        }
                        if (!handledByClutch) {
                            const snap = birthKidsSnapshotOf(t?.key || '', d6Before[t?.key] || '');
                            const born = addChildren(expandBirthKids(snap.kids, snap.count), {
                                target: t?.key || '',
                                // 出生日期优先用**本轮刚报上来的剧情日期**（日期那段还没跑，state 里是上一次的 ✗）
                                date: _when,
                                floor: safeLastMessageIndex(),
                                round: (state().snapshots || []).length + 1,
                                // ★ 一窝几百个时账本要一条不少（胎儿卡只列了前几行 ✓）
                                force: true,
                            });
                            if (born.length) console.log('[Bodycord] 记下了 ' + born.length + ' 个孩子（已分娩）');
                        }
                        // ★ 2026-11-08 产后恢复：**真分娩**（不是破壳）那一轮进恢复期。
                        //   破壳那一路走的是待孵，不占子宫 ⇒ 不进恢复期 ✓
                        //   （无月经那一档由钩子自己判掉：没有周期可恢复 ✓）
                        birthByClutch = handledByClutch;
                        birthWhen = _when || String(currentDate() || '');
                    } catch (e) { console.warn('[Bodycord] 记录孩子失败', e); }
                }
                const st = settings();
                const pending = String(st.cycleSettlePending || '');
                if (pending) {
                    st.cycleSettleMode = pending;
                    st.cycleSettlePending = '';
                    save();
                    console.log('[Bodycord] 周期结算模式换挡为 ' + pending + '（触发：' + ev + '）');
                }
                // 把"怀没怀"一起传进去 ⇒ 受精成功却没怀 ⇒ settleCycle 会记成「着床失败」✓
                // ⚠️ Is_Pregnant 在**契约的 vars 里**（见上面 CONTRACT_TEMPLATE），
                //   读 item 根层永远拿不到 ⇒ 恒 false ⇒ 顺利分娩也会被记成「着床失败」✗
                const _preg = (t?.vars?.Is_Pregnant === true) || /^true$/i.test(String(t?.vars?.Is_Pregnant || ''));
                // ★ 妊娠终止：它是**明确的外部事件**，
                //   归档原因就得写「妊娠终止」⇒ 不许被下面那条"受精成功 + 没怀孕 ⇒ 着床失败"
                //   的自动派生盖掉（那会把最想看的那个原因吞了 ✗）
                const _final = /妊娠终止/.test(ev) ? '妊娠终止' : '';
                // ★ 还要传"是哪个对象在结算" —— 不然会把别人的账一起清零 ✗
                settleCycle(st.cycleSettleMode || 'reset', ev, { pregnant: _preg, target: t?.key, finalReason: _final });
                // ★ 记下来：这个对象**这一轮已经结算过周期**了 ⇒ 下面不再补判（见判定那一段）
                settledThisRound.add(String(t?.key || ''));
                settledEvent.set(String(t?.key || ''), ev);
                if (/已分娩/.test(ev)) evAch.birth.add(String(t?.key || ''));
                // ★ 2026-11-08 产后恢复：真分娩（不是破壳）⇒ 掷一次恢复天数、进恢复期。
                //   ⚠️ 排在 `settleCycle` **之后**：那一步会把这一胎的账并算成「已分娩」，
                //     而且会把周期相关的东西归位（恢复期本来就是"从头一段"）✓
                if (/已分娩/.test(ev) && !birthByClutch) birthRecoveryHook(t?.key, birthWhen);
            }
        } catch (e) { console.warn('[Bodycord] 周期边界处理失败', e); }

        // ★ 2026-11-08：交配后排卵的族 —— 这一轮**交配过**就掷一次（跟有没有内射无关）
        //   `sex_events` 只收有受孕风险的那几笔（戴套且精液没进去的不收）⇒ 不能只靠它 ✓
        const insemDayNow = (() => {
            let d0 = 0;
            try { d0 = Number(cycleDayNum(t?.key)) || 0; } catch { d0 = 0; }
            try {
                if (ledgerWhen.date) {
                    const dd = diffDays(currentDate(), ledgerWhen.date);
                    if (Number.isFinite(dd)) d0 += dd;
                }
            } catch { /* 读不到就用原周期日 */ }
            return d0;
        })();
        try {
            if (t) {
                const mRaw = item?.vars?.mating;
                const mated = mRaw === true || String(mRaw ?? '').trim().toLowerCase() === 'true';
                const events = Array.isArray(item?.sex_events) ? item.sex_events : [];
                if (mated || events.length) {
                    maybeInduceOvu(t.key, {
                        date: String(ledgerWhen.date || currentDate() || ''),
                        clk: String(ledgerWhen.clk || ''),
                        day: insemDayNow,
                    });
                }
            }
        } catch { /* 掷不出不影响这一轮 */ }

        // 内射 / 受孕记录：AI 只报「谁 / 哪个骰子 / 防护情境 / 中没中」，轮次和剧情时间由插件补
        try {
            if (t && Array.isArray(item?.sex_events)) {
                // ★ A1：这一笔的增量由插件按"防护情境 × 阶段基础率 × 卵子质量 × 精子致孕力"算出来。
                //   先算好再进循环 —— 下面掷存活期要看它有没有值（没有贡献就不掷 ✓），
                //   而且"掷不掷"和"落账那个数"必须是同一个值 ✓
                // ★★ 2026-11-09（需求方报：正文明明写着好几次，账里只进了一笔）——
                //   这一格允许"一笔写几回" ⇒ 按次数连落几笔，每一批各掷一次存活期；
                //   序号让同一批里几条一模一样的话也各自入账，不再被当成重复吞掉 ✓
                let sexSeq = 0;
                for (const ev of item.sex_events) {
                    // ★ 2026-11-09（甲方案）：这一格现在收**所有**性行为 ⇒ 不算受孕风险的那些
                    //   （口交 / 手交 / 隔着衣物蹭 / 没有生殖器接触）只进记录，不进账本 ✓
                    const guardKey = (() => {
                        try { return guardKeyOf(String(ev?.protection || '').trim()); } catch { return ''; }
                    })();
                    if (!guardKey || guardKey === 'noRisk') continue;
                    // ★ 这一轮结束时的周期日（上面交配后排卵掷的也是同一个数 ✓）
                    const insemDay = insemDayNow;
                    const gain = (() => {
                        // ★ 2026-11-13（第五批）：把**致孕方**一起传进去 ——
                        //   精子致孕力按提供方那一族取（跨族各取各的）✓
                        try { return inseminationGainOf(t?.key, ev?.protection, insemDay, ev?.note, ev?.by); } catch { return null; }
                    })();
                    const times = sexTimesOf(ev);
                    for (let n = 0; n < times; n++) {
                        // ★ 精子存活（默认关）：开着才给这一批掷存活期
                        let lifeRoll = null;
                        // ★ 看「生效中的模式」，不看开关：规则换挡和数据换挡必须是同一刻 ✓
                        if (settings().cycleSettleMode === 'sperm' && gain != null) {
                            // ★ 2026-11-13（精子卵子存活 第四批）：范围按**精子提供方**那一族取
                            //   （`ev.by` 就是这一笔的提供方；没建档 / 对不上族 ⇒ 跟人类那一条 ✓）
                            const lr = rollSpermLife(String(ev?.by || ''));
                            lifeRoll = lr.value;
                            try {
                                const used = (getLastUsage() || []).slice();
                                used.push({ for: '精子存活', ref: lr.source, value: lr.value, by: 'plugin' });
                                recordUsage(used);
                            } catch { /* 记不上不影响 */ }
                        }
                        recordInsemination(ev, {
                            target: t?.key || '',       // ★ 按对象分账
                            // ★ 周期日走 `cycleDayNum`（插件自己算的，唯一来源 ✓）
                            //   ⚠️ depositDay 会和"窗口切点"（周期日）比大小 ⇒ **必须是同一个数**，
                            //   以前退回轮次 ⇒ 过十几轮之后窗口内的批次被全丢、判定值静默退化 ✗
                            //   ★ 2026-11-08：交配后排卵的族要用**这一轮结束时的**周期日
                            //   （交配可能发生在时间跳跃之后）⇒ 跟上面掷排卵用的是同一个 insemDay ✓
                            day: insemDay,
                            round: (state().snapshots || []).length + 1,
                            floor: safeLastMessageIndex(),
                            sub: t?.profile?.sub || '',
                            lifeRoll,
                            gain,
                            // ★ 这一笔的时间戳用"这一轮结束时的剧情日期 / 钟点"——
                            //   不然会记成推进之前的旧日期（4 号的精子写成 3 号✗）
                            date: ledgerWhen.date || undefined,
                            clk: ledgerWhen.clk || undefined,
                            // ★ 同一批里的第几笔（第一笔仍用老键，老存档里删过的照旧认得 ✓）
                            seq: sexSeq++,
                        });
                    }
                    // ★★ 这一笔的**精液量**记进"精液那笔账" ✓
                    //   规则：取 max（连射两次"少"不该比一次"多"小 ✓）；认不出 ⇒ 一个字不动 ✓
                    //   ⚠️ 这里动的是**精液**（插图底图那六档）；**精子**那张图层走存活期，
                    //     两件事互不影响 ✓（清洗清的是精液，清不掉精子 ✓）
                    try {
                        const amt = spermTierFromText(ev?.amount);
                        // 剧情都写到灌满子宫了，判定却只涨一点 ——
                        //   AI 现在会报 `in_womb`（是不是直接射进子宫）⇒ 是的话子宫按这次的量涨 ✓
                        // ★ 2026-10-30：孕期由 store 那边封（宫颈被粘液栓封着，精液进不去子宫）⇒
                        //   模型报了 true 也不作数，这里不用再判一次孕 ✓
                        const iw = ev?.in_womb === true || String(ev?.in_womb ?? '').trim().toLowerCase() === 'true';
                        if (amt && amt !== 'empty') bumpSpermLoad(t?.key || '', amt, iw);
                    } catch { /* 记不上不影响收报告 */ }
                }
            }
        } catch (e) { console.warn('[Bodycord] 记录内射事件失败', e); }

        // ★ 事后避孕药：AI 只报**事实**，×0.2 由插件算 ✓
        //   ⚠️ 按"同一个对象 + 同一个周期日"去重（AI 很可能连着两轮都报 true，
        //     它记的是剧情事实 ⇒ 不去重会把累计率反复打折 ✗）
        try {
            const pill = item?.vars?.emergency_pill;
            const on = pill === true || String(pill ?? '').trim().toLowerCase() === 'true';
            if (t && on) {
                recordEmergencyPill(t?.key || '', cycleDayNum(t?.key), {
                    round: (state().snapshots || []).length + 1,
                });
            }
        } catch (e) { console.warn('[Bodycord] 记录事后避孕药失败', e); }

        // ★★ 分层插图：**清理** ⇒ 精液量**降档**（最低到「残留」，不归零 ✓ —— 洗完还有残余 ✓），
        //   降几档由设置页「清理效率」那三档决定（标准 / 快洗 / 一次到底，默认标准）：
        //   标准＝阴道 满/多 掉 1 档、中/少 掉 2 档，子宫恒掉 1 档
        //   （2026-10-19：二次元的量得洗好几次，固定步长让"满"两次就见底 ✗）
        //   同时把「中出」那张收掉 ✓
        //   ⚠️ 清洗清的是**精液**；**精子**那张图层走存活期、不受它影响 ✓
        try {
            const cl = item?.vars?.cleaned;
            const did = cl === true || String(cl ?? '').trim().toLowerCase() === 'true';
            if (t && did) decaySpermLoad(t?.key || '');
        } catch (e) { console.warn('[Bodycord] 记录清理失败', e); }

        // ★ 受精判定**不在这儿做**：它的判据是"这个对象的周期日过没过
        //   受孕窗口最后一天"，而周期日要等当前剧情日期定下来才读得准 ⇒ 搬到下面"日期"那一段
        //   **之后**统一跑（见 `judgeCycleFor`）。放在这儿会读到上一轮的日期、判定整整晚一轮 ✗
    }

    // ★★ 「新面孔」：剧情里出现过的别人，让引擎顺手报一次
    //   名字 ＋ 种族 ⇒ 插件把他登记成**轻档**（只存基础信息、不进名单、不占名额 ✓）。
    //   为什么需要：联系人那一栏会认出"只做过 / 只出现过"的名字，而没档案的名字
    //   插件手里没有种族可读 ⇒ 只能写「种族未知」
    //   ⚠️ 放在结果循环**之后**：同一个人要是也在名单里，以名单那一份为准（上面已经收下了）✓
    try {
        // ★★ 2026-11-18：第二道闸撤了 —— 轻档现在就是"这一轮出现过、还不是正式档的人"的登记处，
        //   跟「提前建档」开关无关（需求方定的：轻档一直在）。原来关着开关时按"targets 里有没有身体事实"
        //   一筛，等于把没做过的名字全丢掉 ⇒ 轻档那一栏永远是空的 ✗
        //   契约里已经写清"只是被提一句名字的路人不要报"，剩下由 `applyNewFacesReport` 自己校验 ✓
        const faces = Array.isArray(json.newFaces) ? json.newFaces : [];
        const made = applyNewFacesReport(faces);
        for (const x of made) console.log('[Bodycord] 登记了新面孔（轻档）：' + x.name);
    } catch (e) { console.warn('[Bodycord] 登记新面孔失败', e); }

    // 这一轮的取用对账在上面的结果循环**之前**就写好了（见那里那段说明 ✓），
    // 插件自己掷的那几颗是后来叠上去的，这里不要再写一遍（会覆盖掉它们 ✗）

    // ★★ 日期（**日期加减搬进插件**）
    //   ① 剧情**明确写出了日期** ⇒ 照抄进 Story_Date，插件认（含自定义写法）
    //   ② 剧情只写了**跨度** ⇒ 只报 Story_Days_Passed（天数），日期由插件往后推 ✓
    //   ③ 两个都报了（剧情先给了一天、又说了跨度）⇒ **先落日期、再推跨度** ✓
    //   ④ Story_Date 认不出来（写法对不上 / 报了未来日期）⇒ 退化成"只推跨度"，
    //      **绝不把日期丢掉、也绝不往回走** ✓（比"照抄系统日期"那套老叮嘱靠得住）
    try {
        const list = (json.targets || []).filter(x => x && typeof x === 'object');
        const first = list[0] || {};
        // ★★ 真 BUG（跟"读根层的 Is_Pregnant、而契约写在 vars 里"同一族；
        //   ⚠️ 别把那个被禁的写法原样抄进注释 —— 断言是拿它扫全文件的 ✗）：
        //   契约把这些字段都放在 **vars 里**，而这里原来读的是 target 的**根层** ⇒
        //   永远读不到 ⇒ 引擎报回来的日期被丢掉、虚拟日期只会停在起点（剧情里写了
        //   "三天后"也不走 ✗）。⇒ 先读 vars，再退回根层（两种形状都认，别挑食 ✓）。
        // ★ 这几个字段契约放在**每个**对象里，
        //   而模型可能只填在其中一个人那一栏 ⇒ 逐个扫一遍，谁填了先用谁的 ✓
        //   （以前只看名单里第一个 ⇒ 别人那一栏填的日期 / 跨度 / 钟点会被丢掉，
        //     表现是"剧情里写了三天后，日历却停在原地"✗）
        const valOf = (t, k) => {
            const vv = (t.vars && typeof t.vars === 'object') ? t.vars[k] : undefined;
            const v = (vv !== undefined) ? vv : t[k];
            return (v === undefined || v === null || String(v).trim() === '') ? undefined : v;
        };
        const pick = (k) => {
            for (const t of list) { const v = valOf(t, k); if (v !== undefined) return v; }
            return undefined;
        };

        const reported = String(pick('Story_Date') || '').trim();
        // 跨度：**整个世界一个数** —— 上面预扫时已经算好了（`daysPassedNow`），
        //   这里不要再算一遍（两处各算一遍正是"日期走了、痕迹没消"那个坑的来源 ✗）
        const days = daysPassedNow;

        const cur0 = currentDate();
        // ★★ 这一轮时间怎么跳的：引擎报的 `time_jump` ＋ 玩家有没有自己定过那一档——
        //   ① 玩家定过 ⇒ 只接管：身体有没有经历这一半（**方向仍按引擎报的日期事实** ✓）
        //   ② 没定过 ⇒ 两半都按引擎报的 ✓
        //   ③ 它没报 / 认不出 ⇒ 当"没跳"（老行为，零变化 ✓）
        const jumpNow = (() => { try { return parseTimeJump(json?.time_jump); } catch { return { dir: 'none', skipBody: false, only: [] }; } })();
        // 世界那格的答案
        const bodySkips = (() => {
            try { if (timeJumpSkipsBodyManual()) return timeJumpSkipsBody(); } catch { /* 忽略 */ }
            return jumpNow.skipBody;
        })();
        // ★★ 引擎**点名**的那几个（"未来·经历：甲、乙" 那种写法）——
        //   它的语义是：**只有**这几个人跟那个说法一致，其余的人是相反的那一档 ✓
        //   ⇒ 逐个对象算：他在点名里 ⇒ 按引擎说的；不在 ⇒ 取反 ✓
        const namedKeys = (() => {
            const names = Array.isArray(jumpNow.only) ? jumpNow.only : [];
            if (!names.length) return null;
            const out = new Set();
            for (const nm of names) {
                let hit = null;
                try { hit = findTargetByReportedName(nm, { skipUser: true }); } catch { hit = null; }
                if (hit?.key) out.add(String(hit.key));
            }
            return out.size ? out : null;
        })();
        const skipSaidFor = (key) => {
            if (!namedKeys) return null;                      // 没点名 ⇒ 按世界 ✓
            return namedKeys.has(String(key)) ? bodySkips : !bodySkips;
        };
        // ★ **往回跳只有它明确说了才放行** —— 它照抄旧日期（枚举报"无"）时照旧被挡住，
        //   那条"防模型把时间轴弄倒退"的规则一点没丢 ✓
        const allowBack = jumpNow.dir === 'backward';
        let backJumped = false;
        // ★★ 2026-10-16（它没有跟着剧情里的时间走，它跟着的是自己的时间）——
        //   那一轮把「同一天的时间快进」（下午 → 晚上六点半）报成了过了一夜 ⇒ 日期 +1，
        //   之后剧情每楼都写着 9 月 3 日，却因为"日期只许往前"一直回不来 ✗
        //   ⇒ 补一条**很窄**的自愈：报的日期只早一天、这一轮又没报跨度 ⇒ 按剧情修回来 ✓
        //     四态与判据都在 `storyDateUpdate()` 里（抽成纯函数好上断言 ✓）
        //   ⚠️ **只退日期**，不动"周期起始"那类已记日期：那一轮默认是"身体经历了"，
        //     本来就没搬过（真搬过的那种走穿越那套出口 ✓）
        //   ⚠️ 不静默：留一条提醒（气泡里看得到"按剧情退回来一天"）✓
        let healedTo = '';
        let dateSettled = false;      // 这一轮有没有"按报的日期落下去"（落了就不再吃跨度 ✓）
        if (reported && !/^（/.test(reported)) {
            const backD = cur0 ? diffDays(cur0, reported) : null;
            const canBack = !!(cur0 && backD !== null && backD < 0 && allowBack && (() => {
                try { return canShiftRecordedDatesBy(backD); } catch { return false; }
            })());
            const upd = storyDateUpdate(cur0, reported, days, allowBack, canBack);
            if (upd.act === 'set' || upd.act === 'back' || upd.act === 'heal') setCurrentDate(upd.reported, 'story');
            if (upd.act === 'back') backJumped = true;
            if (upd.act === 'heal') healedTo = upd.reported;
            if (upd.act === 'set') dateSettled = true;
        }
        if (healedTo) {
            try {
                const tn = (roster || [])[0] || null;
                const tk = String(tn?.key || state().active || '');
                if (tk) upsertAlert({
                    kind: 'dayfix', target: tk, sub: '',
                    name: String(displayName(tn) || tk),
                    date: String(healedTo || ''),
                    note: '剧情里的日期比系统记的早一天（多半是上一轮把"同一天的时间快进"报成了过了一夜），已按剧情把日期退回来一天',
                });
            } catch { /* 忽略 */ }
            console.log('[Bodycord] 按剧情把日期修回来一天：' + cur0 + ' → ' + healedTo);
        }
        if (!currentDate()) setCurrentDate(FICTION_DATE_START, 'fiction');
        // ★ 推跨度这一步**由插件做**（不是 AI 做）—— 上一步刚落下的日期就是"起点" ✓
        // ⚠️ mode 要沿用**当前**那份来源：一律传 'fiction' 的话，剧情本来给了日期
        //   （dateMode = 'story'）也会被改写成"虚拟日历" ⇒ 界面的「时间来源」读数与
        //   喂回 AI 的事实都写错 ✗
        // 明明四号却跳到五号——
        //   根因：报了日期（设为 4 号）之后，又按跨度 +1 ⇒ 多走一天 ✗
        //   ⇒ 定成"日期优先"：这一轮只要落了日期，跨度就当没报（提示词也改成两样只报一样 ✓）
        if (days > 0 && !dateSettled) advanceDate(days, dateMode() === 'story' ? 'story' : 'fiction');
        if (days > 0 && dateSettled) {
            try { console.warn('[Bodycord] 这一轮既报了日期又报了跨度，按"日期优先"忽略跨度 ' + days + ' 天'); } catch { /* 忽略 */ }
        }
        // 都第二天了为什么周期没有推进？——
        //   根因：**对象是先处理的、日期是后推的** ⇒ 那一轮算出来的阶段名 / 进度 / 基础率
        //   还是按旧日期算的 ✗ ⇒ 日期真的动过之后，按新日期再算一遍 ✓
        //   （用的是同一套 `deriveCycleFields`，不是另写一份 ✓）
        try {
            if (String(currentDate() || '') !== String(cur0 || '')) {
                for (const t of (roster || [])) refreshCycleFieldsOf(t?.key || '');
            }
            // ★ 2026-10-26：日期动过 ⇒ 预产期按"孕期总天数"重算一遍
            //   （提醒和读数都用现算的那天，玩家不会看到好几年前的预产期）
            refreshDueDates();
        } catch { /* 忽略 */ }
        // ★★ 「这一跳算不算该角色的身体时间」——**按人算**（
        //   不能世界一起固定 ✗；同一个世界观里"两拨人经历不同"也要各记各的账 ✓）
        //   ① 没经历的那些 ⇒ 把**他自己的**已记日期搬同样多 ⇒ 相对量守恒（生理量不动 ✓）
        //   ② 经历的那些 ⇒ 一个字都不动（周期、孕周、结算照常走 ✓）
        //   ③ 全都没经历 ⇒ 走老行为（连世界上的事一起搬 ✓）
        //   ⚠️ 往回跳（backJumped）照旧按"只挪日历"处理（真倒流的账要玩家亲手回滚 ✓）
        if (cur0) {
            const jumpD = diffDays(cur0, currentDate());
            if (jumpD) {
                const all = (roster || []).map((t) => String(t?.key || '')).filter(Boolean);
                const skippers = all.filter((k) => bodySkipsFor(k, bodySkips, skipSaidFor(k)));
                if (skippers.length && skippers.length < all.length) {
                    shiftRecordedDatesBy(jumpD, { only: skippers });        // 混合 ⇒ 只搬那几个人自己的
                } else if (skippers.length || backJumped) {
                    shiftRecordedDatesBy(jumpD);                            // 全体 ⇒ 老行为
                }
                // ★ 发生过时间跳跃 ⇒ 下一轮问一次标签（换篇就发生在跳跃那一下 ✓）
                try { setTagAskPending(true); } catch { /* 忽略 */ }
            }
        }
        // ★★ 痕迹按**剧情日期**推进（不问模型"过了几天"）——
        //   锚点 `tracesDecayedOn` 记"已经消到哪一天"，每次推演结束按日期差补上 ✓
        //   为什么不用 Story_Days_Passed：模型大多填 Story_Date（契约要求这时天数填 0）
        //   ⇒ 只看天数的话，日期走了一天痕迹也不动（"身体痕迹不会消退" ✗）
        //   身体没经历这段的人不消：跟"挪已记日期"同一套判据 ✓
        try {
            const nowD = currentDate();
            const lastD = String(state().tracesDecayedOn || '');
            if (nowD) {
                if (!lastD) {
                    // 旧存档 / 新聊天第一次：只记锚点，不追溯（不要一上来就把陈年痕迹全消掉 ✓）
                    state().tracesDecayedOn = nowD;
                    commit();
                } else if (nowD !== lastD) {
                    const dd = diffDays(lastD, nowD);
                    if (dd > 0) {
                        for (const k of (roster || []).map((x) => String(x?.key || '')).filter(Boolean)) {
                            try {
                                if (bodySkipsFor(k, bodySkips, skipSaidFor(k))) continue;
                                decayTracesForTarget(k, dd);
                            } catch { /* 单个失败不影响别人 */ }
                        }
                        // ★ 2026-11-04（方案甲）：锚点**只许往前推** ——
                        //   日期退回过去时（dd < 0）锚点必须留在原来那天，
                        //   否则以后走回来会把同一段又消一遍 ✗（跟手动那两颗按钮同一条规矩 ✓）
                        state().tracesDecayedOn = nowD;
                        commit();
                    }
                }
            }
        } catch (e) { console.warn('[Bodycord] 按日期推进痕迹失败', e); }
        // ★★ 真倒流（引擎报了「过去·经历」）——
        //   ① **绝不自动退账**：整套回滚是破坏性操作，必须玩家在时光机里亲手点 ✓
        //   ② 只留一条提醒，告诉玩家去哪儿点 ✓（这条提醒是 state 的一部分 ⇒
        //      玩家真去回滚了，连这条提醒也会跟着退掉 ✓）
        try {
            if (backJumped && !jumpNow.skipBody) {
                const t0 = roster?.[0] || null;
                const tKey = String(t0?.key || state().active || '');
                if (tKey) {
                    upsertAlert({
                        kind: 'rewind', target: tKey, sub: '',
                        name: String(displayName(t0) || tKey),
                        date: (() => { try { return currentDate() || ''; } catch { return ''; } })(),
                        note: '这一轮推演报的是真倒流（那段时间要作废）：去时光机点「从这里重新开始」，退回那一楼之前',
                    });
                }
            }
        } catch (e) { console.warn('[Bodycord] 写真倒流提醒失败', e); }
        // ★ 钟点：模型报了 `Story_Time` 就采纳（认不出来 ⇒ 不动 ✓）
        //   ⚠️ 跟日期不同：**同一天里时间可以往回**（剧情倒叙 / 重看都正常）⇒ 这里不拦 ✓
        if (timeUnitNow() !== 'none') {
            const min = parseClock(pick('Story_Time'));
            if (min !== null) setCurrentTime(min);
        }

        // ★★ 每个对象各自的「上次月经日」（**按对象** ✓）
        //   规则：生理阶段初始化时上次经期可以不用算，
        //   只有剧情推的时候才会算上次月经：
        //     ① 剧情**明确交代**了那天 ⇒ 以它为准，把这个对象的"第几天"拨过去
        //     ② 没交代 ⇒ **一个字都不动**（初始化不算，也绝不会因为改参数而重算 ✗ 红线 ✓）
        //     ③ 还没有周期状态的对象（老存档 / 刚建档）⇒ 种上"新存档起始天数" ✓
        const cur = currentDate();
        for (const rt of roster) {
            if (!rt?.key) continue;
            const said = cycleStarts.get(rt.key);
            if (said && cur) {
                const back = diffDays(said, cur);
                // back 落地了才写（报了未来日期 / 报错 ⇒ 不写，宁可不动 ✓）
                if (back !== null && back >= 0) {
                    // ★ 2026-11-08 产后恢复：剧情明说月经来了 ⇒ 以剧情为准，当场结束恢复期
                    //   （跟"剧情报了上次月经日就以它为准"是同一条规矩 ✓）
                    try { if (postpartumMarkerOf(rt.key)) clearPostpartumFor(rt.key); } catch { /* 清不掉不影响写天数 */ }
                    const _prevStart = (() => { try { return cycleStartDateOf(rt.key); } catch { return ''; } })();
                    setCycleDayOf(rt.key, back + 1, cur);
                    // ★ 2026-11-13（2.7 第二批）：新的上次月经日 ⇒ 新周期开始，给这一段掷长度。
                    //   ⚠️ 只有**起点真的变了**才掷（模型把同一个日子再报一遍时不许重掷 ✗）
                    //   ⚠️ 2026-11-13（第三批修）：比的是**日子**不是字面 ——
                    //     模型写「5月13日」、插件算出来是「2022年05月13日」时，字面永远不等
                    //     ⇒ 同一段周期每轮都重掷，长度会飘 ✗
                    const _sameStart = (() => {
                        if (!_prevStart || !said) return false;
                        try { return diffDays(_prevStart, said) === 0; } catch { return false; }
                    })();
                    if (!_sameStart) {
                        try { drawCycleLenNowOf(rt.key); } catch { /* 掷不了就回落静态值 */ }
                    }
                }
            }
            try { ensureCycleState(rt.key); } catch { /* 忽略 */ }
            // ★ 2026-11-01：回喂给模型的那格「上次月经日」和「现在是周期第几天」用**同一个来源**
            //   （以前 vars 里那格一直是模型上一次报的旧值，跟插件算的能差出好几天 ⇒ 它按旧的算天数，
            //     面板却是另一个数，两边永远对不上 ✗）
            try {
                const csd = cycleStartDateOf(rt.key);
                const t2 = state().targets?.[rt.key];
                if (csd && t2) {
                    if (!t2.vars || typeof t2.vars !== 'object') t2.vars = {};
                    if (String(t2.vars.Cycle_Start_Date || '') !== csd) { t2.vars.Cycle_Start_Date = csd; commit(); }
                }
            } catch { /* 忽略 */ }
        }
    } catch (e) { console.warn('[Bodycord] 处理虚拟日期失败', e); }

    // ★★ 日期定下来之后、**时间型结算之前**，先同步一次孕期状态。
    //   顺序是这个 bug 的唯一防线：到点该"着床完成"的对象，如果先让时间型结算跑，
    //   它会被当成"受精成功却没过成孕"结算成**着床失败**（周期账一起清掉 ✗）。
    //   先切 true ⇒ `timeSettleDue` 第一句 `isPregnant(t)` 就把这个对象跳过了 ✓
    // ★ 着床判定要排在切孕**之前**（判定先掷，见下）
    // ★ 记下判定前的孕状态 —— 这一轮如果**判定之后**才切孕，模型那段文字是写在判定之前的，
    //   必须在 calc 尾巴上标一句时间点，否则同一屏会出现"面板已孕、占卜台还说待着床"✗
    const pregBeforeSettle = new Map();
    try { for (const t of roster) pregBeforeSettle.set(String(t?.key || ''), String(t?.vars?.Is_Pregnant ?? '').toLowerCase() === 'true'); }
    catch { /* 记不上就算了 */ }
    try {
        for (const t of roster) { try { settleImplantFor(t); } catch { /* 单个失败不影响别人 */ } }
    } catch (e) { console.warn('[Bodycord] 着床判定失败', e); }
    try {
        for (const t of roster) syncPregnancyState(t.key);
    } catch (e) { console.warn('[Bodycord] 结算前同步孕期状态失败', e); }
    // ★ 2026-11-06（第五批）：卵生到日子了也在这里推进（产卵 / 破壳）——
    //   破壳＝出生，所以要排在时间型结算**之前**（同「先切孕再结算」那条防线 ✓）
    try {
        for (const t of roster) {
            const k = String(t?.key || '');
            if (!k) continue;
            const r = syncEggStates(k, { floor: judgeFloor, round: (state().snapshots || []).length + 1, onBirth: birthRecoveryHook });
            if (r && r.hatched) evAch.birth.add(k);
        }
    } catch (e) { console.warn('[Bodycord] 同步卵生状态失败', e); }
    // 回包之后才切孕的（日期这一轮才跨过着床日）也算这一轮的事件 ✓
    try {
        for (const t of roster) {
            const k = String(t?.key || '');
            if (!k) continue;
            if (pregBeforeSettle.get(k) === false && isPregnant(t)) evAch.conceive.add(k);
        }
    } catch { /* 忽略 */ }
    // ★ 判定/切孕发生在回包之后 ⇒ 给模型那段计算说明补一句"这是判定之前写的"（不删它的话 ✓）
    try {
        for (const t of roster) {
            const k = String(t?.key || '');
            if (!k) continue;
            const nowPreg = String(t?.vars?.Is_Pregnant ?? '').toLowerCase() === 'true';
            if (pregBeforeSettle.get(k) === nowPreg) continue;
            const j = (() => { try { return getOvuJudgment(k); } catch { return null; } })();
            const note = nowPreg
                ? '｜这一轮推演之后：着床判定成功，已切到已孕（上面的文字写在判定之前）'
                : (j && j.implantPassed === false ? '｜这一轮推演之后：着床判定没成（上面的文字写在判定之前）' : '｜这一轮推演之后：孕期状态有变化');
            if (!t.profile || typeof t.profile !== 'object') t.profile = {};
            const cur = String(t.profile.calc || '');
            if (!cur.includes('这一轮推演之后')) t.profile.calc = cur ? (cur + note) : note.replace(/^｜/, '');
        }
    } catch (e) { console.warn('[Bodycord] 补计算说明的时间点失败', e); }

    // ★★ 时间型周期结算 ——
    //   插在**日期那段之后**（周期日要按最新日期算 ✓）、**受精判定之前**
    //   （本周期结了就不该再判）。
    //   为什么必须插件自己干：A/B 这两条插件手里全都有（周期日 / 排卵日 / 上次结算日），
    //   让 AI 去判时机等于让它替插件算账（插件能算的别让 AI 代劳 ✓）；事件型（来月经 / 分娩 /
    //   妊娠终止）仍然只能由 AI 报，那条路照旧走上面的 `Cycle_Event`。
    try {
        for (const t of roster) {
            const tKey = String(t?.key || '');
            if (!tKey || settledThisRound.has(tKey)) continue;
            // ★ 2026-11-08 产后恢复：恢复日过了 ⇒ 先把周期交给「从恢复日起算」那一套
            //   （必须在判「该不该结算」之前，否则下一轮还会按恢复日公式算回大数 ⇒ 反复结算 ✗）
            try { handOverPostpartum(tKey); } catch { /* 交接不了就照原样 */ }
            let due = { due: false, why: '' };
            try { due = timeSettleDue(t); } catch (e) { console.warn('[Bodycord] 结算判据失败', e); }
            if (!due.due) continue;
            try {
                // ★ 2026-11-01：结算后按**周期长度折回**，不再写死第 1 天
                // ★ 2026-11-13（2.7 第二批）：折回＋掷长度收进 `beginCycleAfterSettle`
                //   （时间跳跃跨过好几段时，**每一段各掷一次**，不是拿一个值套三段 ✓）
                const _dNow = Number(cycleDayNow(tKey)) || 1;
                const _nx = beginCycleAfterSettle(tKey, _dNow);
                const r = settleCycle(settings().cycleSettleMode || 'reset', due.reason, { pregnant: false, target: tKey, cycles: _nx.cycles });
                // ★ 结算完把周期**按周期长度折回**（第 len+1 天 = 新周期第 1 天）——
                //   不然下一轮周期日还 > 周期长度，会**每轮重复结算** ✗
                //   ⚠️ 但这一轮它已经报了新的上次月经日（剧情明说月经来潮）⇒ 以它为准，别抢锚点 ✗
                if (!cycleStarts.get(tKey) && currentDate()) setCycleDayOf(tKey, _nx.day, currentDate());
                settledThisRound.add(tKey);
                console.log('[Bodycord] 时间型周期结算（' + (displayName(t) || tKey) + '）：'
                    + due.why + ' ⇒ ' + (r?.reason || due.reason));
            } catch (e) { console.warn('[Bodycord] 时间型结算失败', e); }
        }
    } catch (e) { console.warn('[Bodycord] 时间型结算遍历失败', e); }

    // ★★ **事件型结算也要把周期日拨回第 1 天**。
    //   为什么现在必须插件自己干：契约里那格 `Time_Scale` 已经删了，模块正文叫它
    //   "分娩 / 妊娠终止时把 Time_Scale 重置为 Day1" ⇒ 重置这活儿一直挂在 AI 身上。
    //   那格删了 ⇒ 插件不自己拨，周期日会**停在怀孕/分娩前那一天**，
    //   后面的阶段、孕周、批次日期全跟着错 ✗
    //   ⚠️ 锚点仍然以**剧情报的「上次月经日」优先**（`cycleStarts` 在日期那段已经落过账）✓
    try {
        for (const [key, ev] of settledEvent) {
            if (!/新周期开始|已分娩|妊娠终止/.test(String(ev))) continue;
            if (cycleStarts.get(key)) continue;                  // 剧情明说了那天 ⇒ 以它为准，别抢锚点 ✗
            if (!currentDate()) continue;                        // 连剧情日期都没有 ⇒ 不假造锚点 ✓
            // ★ 2026-11-08 产后恢复：这一轮刚进恢复期（分娩）⇒ **不拨回第 1 天**，
            //   那一段由恢复日来算（拨回去等于把恢复期冲掉 ✗）
            let _pp = null;
            try { _pp = postpartumOf(key); } catch { _pp = null; }
            if (_pp) continue;
            setCycleDayOf(key, 1, currentDate());
            // ★ 2026-11-13（2.7 第二批）：事件型也算新周期开始 ⇒ 给这一段掷长度
            try { drawCycleLenNowOf(key); } catch { /* 掷不了就回落静态值 */ }
            console.log('[Bodycord] 事件型结算后把周期日拨回第 1 天（' + key + '）：' + ev);
        }
    } catch (e) { console.warn('[Bodycord] 事件型结算后的周期日重置失败', e); }

    // ★★ 受精判定：由插件自己掌握**时机与判定值**
    //   ⚠️ 必须排在"日期"那一段**之后**：判据是"这个对象的周期日过没过受孕窗口最后一天"，
    //     而周期日要等当前剧情日期定下来才读得准（放前面会读到上一轮的日期 ⇒ 判定整整晚一轮 ✗）
    //   逐个对象跑（这一轮没出场的对象也算 —— 日子照样在走，判定不该因为它没出场就漏掉 ✓）
    try {
        for (const t of roster) {
            // ★ 这一轮已经结算过周期的对象不再补判（见 settledThisRound 那段说明 ✓）
            if (settledThisRound.has(String(t?.key || ''))) {
                console.log('[Bodycord] 受精判定跳过（' + (displayName(t) || t?.key || '?')
                    + '）：这一轮刚结算过周期');
                continue;
            }
            try {
                // ★ 无月经档没有周期 ⇒ 走"这一轮结束判一次"的另一条路
                // ★ 2026-11-08 产后恢复同理：没有窗口、能怀 ⇒ 也走那条路（需求方拍板的）
                let _noCycle = false;
                try { _noCycle = periodModeOf(t?.key) === 'amenorrhea' || inPostpartumOf(t?.key); } catch { _noCycle = false; }
                let _jr = null;
                if (_noCycle) _jr = judgeAmenorrheaFor(t);
                else _jr = judgeCycleFor(t, rejudgeKeys, aiCand.get(t?.key) || []);
                if (_jr && _jr.judged && _jr.passed) evAch.fertilize.add(String(t?.key || ''));
            } catch (e) {
                console.warn('[Bodycord] 受精判定失败（' + (displayName(t) || t?.key || '?') + '）', e);
            }
        }
    } catch (e) { console.warn('[Bodycord] 受精判定遍历失败', e); }

    // ★★ 判定刚写完 ⇒ **d2 / d4 要立刻按新判定重算** ——
    //   它们原本在 `upsertTargetResult` 里算，而那一步在判定**之前**
    //   ⇒ 判定失败的这一轮，面板还停在「待受精精子存活中，窗口结束时判定」✗
    //   结算已经发生，文字必须当场变 ✓
    try {
        for (const t of roster) {
            if (!t || !t.key) continue;
            if (!t.profile || typeof t.profile !== 'object') t.profile = {};
            if (!isProfileFieldFixed(t.key, 'd2')) {
                const d2 = fertilityRateTextOf(t.key);
                if (d2) t.profile.d2 = d2;
            }
            // ★ 2026-11-15（反馈复查：这一格被自动重算无条件覆盖，手改存不住）——
            //   `d4` 这一句原来**不看手改修正** ⇒ 玩家在改数值里填的致孕方，
            //   下一楼推演无条件被插件算的「无」盖掉（d2 / d5 都看了，就漏了这一格 ✗）
            if (!isProfileFieldFixed(t.key, 'd4')) {
                const d4 = impregnatorTextOf(t.key);
                if (d4) t.profile.d4 = d4;
            }
            // ★★ 2026-10-28（需求方报：d5 晚一轮 / 快照里还是旧状态）——
            //   d5 的前半截要在**这一轮的 awareness_event 写完之后**再拼一次。
            //   `upsertTargetResult` 排在事件之前 ⇒ 那一步拼出来的是旧状态；
            //   这里补一次，这一轮的面板文字和快照就都是对的 ✓
            //   ⚠️ 玩家手改过 d5 的照旧听玩家的（跟 d2 同一条判据 ✓）
            try {
                if (!isProfileFieldFixed(t.key, 'd5')) {
                    const d5 = awarenessTextOf(t.key, aiD5.get(String(t.key)) || t.profile.d5 || '');
                    if (d5) t.profile.d5 = d5;
                }
            } catch { /* 拼不上不影响别的 */ }
            try { patchRow1ForEgg(t.key); } catch { /* 补不上不影响显示 */ }
        }
    } catch (e) { console.warn('[Bodycord] 判定后重算 d2/d4 失败', e); }

    // ★★ A5（2026-10-14）：**胎数 / 孩子性别判定** —— 也排在日期与受精判定**之后** ✓
    //   判据：孕上了（Is_Pregnant 刚切 true）且这一胎还没判过 ⇒ 插件按正文那张表 ＋
    //   这一轮池子里的数自己判，然后把胎数与各胎性别写进 d6（模型那份当素材 ✓）。
    //   ⚠️ `applyFetusPlanOf` 每轮都跑（幂等）：模型下一轮改了描述也照样对齐胎数与性别 ✓
    try {
        for (const t of roster) {
            try { ensureFetusPlanFor(t); } catch { /* 单个失败不影响别人 */ }
            try { applyFetusPlanOf(t?.key); } catch { /* 同上 */ }
            // ★ 2026-11-06（第四批）：生长情况那句按条目里的发育段写（条目读不出就一个字不动 ✓）
            try { syncFetusGrowthLine(t, devStagesFor(t)); } catch { /* 同上 */ }
            // ★ 2026-10-24：同卵组内三项一致（人类靠 plan 统一，人外靠这一句）
            try { unifySameOvumTraits(t?.key); } catch { /* 同上 */ }
            // ★ 2026-10-24：天赋的「强度」由插件按档位填（模型只写内容）
            try { applyTalentStrength(t?.key); } catch { /* 同上 */ }
        }
    } catch (e) { console.warn('[Bodycord] 胎数/性别遍历失败', e); }

    // ★★ 成就落库：放在日期那一段**之后** —— 成就记的是剧情日期，要拿最新那份 ✓
    //   ★ 2026-10-24：收集也挪到这儿 —— 成就不按对象分，回包里在**顶层**一份，
    //     每条带「关于谁」，这里按名字认人（认不出来只记名字，不硬塞给名单里的人）✓
    try {
        achNew.push(...collectReportedAchievements(json, 8));
        if (achNew.length) {
            // ★★ 2026-10-23：**事件成就按真结果筛** ——
            //   模型是在回包前写的（它按正文看出日子跨过了），可受精 / 着床的结果是插件回包后
            //   才掷的 ⇒ 它写的那条可能没成。这里按这一轮**真的发生**的事件集合筛，
            //   没发生的那条丢掉；留下的打事件键，重推 / 回滚不会重复解锁 ✓
            const TYPE_TO_SET = { '受精成功': 'fertilize', '着床完成': 'conceive', '分娩': 'birth' };
            const kept = [];
            for (const a of achNew) {
                const evKind = TYPE_TO_SET[String(a?.type || '').trim()];
                if (!evKind) { kept.push(a); continue; }
                const tk = String(a.targetKey || '');
                if (!tk) {
                    console.log('[Bodycord] 成就丢弃：事件成就没写清「关于谁」，认不出是哪个对象（' + a.name + '）');
                    continue;
                }
                // ★ 2026-10-23（需求方报：这条吐槽写错了）—— 事件成就写的必须是**结果**；
                //   模型有时候会写成"到了判定日、还得掷骰子、等着看结果"那种"还没发生"的话，
                //   这种宁可不弹，也别弹一条意思反了的 ✗
                //   ⚠️ 只查**名字和吐槽**：`why` 是"因为什么触发"的事实说明，
                //     写「到达着床判定日，受精卵完成着床」是正确的，查它会把好成就误杀 ✗
                if (/(判定日|等着|等待|结果还没|还没出|还得掷|掷骰子)/.test(
                    String(a.name || '') + String(a.quip || ''))) {
                    console.log('[Bodycord] 成就丢弃：模型把事件成就写成了"等待结果"（' + a.name + '），不是结果本身');
                    continue;
                }
                // ★ 2026-10-23（需求方报：回包给了成就却被吃掉）——
                //   事件是不是"这一轮才发生"不能只看本轮集合：需求方重推时这胎**已经怀上了**，
                //   本轮当然不会有"刚切孕"的记录，但这条成就该记 ✓
                //   ⇒ 着床完成：本轮切孕了 **或当前确实怀着**；受精成功：本轮判了 **或判定本来就是 passed** ✓
                let eventOk = evAch[evKind].has(tk);
                if (!eventOk && evKind === 'conceive') {
                    try { eventOk = String(state().targets?.[tk]?.vars?.Is_Pregnant ?? '').toLowerCase() === 'true'; } catch { /* 忽略 */ }
                }
                if (!eventOk && evKind === 'fertilize') {
                    try { eventOk = getOvuJudgment(tk)?.passed === true; } catch { /* 忽略 */ }
                }
                if (!eventOk) {
                    console.log('[Bodycord] 成就丢弃：模型提前写了「' + a.name + '」，但这一轮没有发生「' + a.type + '」');
                    continue;
                }
                let id = currentDate() || '';
                try {
                    const j = getOvuJudgment(tk);
                    if (evKind === 'fertilize') id = String(j?.doneDate || '') || ('Day' + (j?.day || ''));
                    else if (evKind === 'conceive') id = String(j?.doneDate || '') || id;
                } catch { /* 取不到就用今天 */ }
                kept.push(Object.assign({}, a, { key: evKind + ':' + tk + ':' + id }));
            }
            achNew.length = 0;
            achNew.push(...kept);
            // ★★ 2026-10-24（需求方：不能吞任何数据）——
            //   普通成就不再按楼层节流、也不再按一轮 4 条截断：模型写了几条就收几条。
            //   只保留事件成就的正确性筛选（类型对不上 / 写成“等待结果”的才丢）✓
            if (achNew.length) {
                const n = addAchievements(achNew, { date: currentDate(), floor: judgeFloor });
                if (n) console.log('[Bodycord] 解锁成就 ' + n + ' 条');
            }
        }
    } catch (e) { console.warn('[Bodycord] 记录成就失败', e); }

    const misses = roster.filter(t => !updated.includes(displayName(t)));
    refreshRaw({ force: true });
    // 记一条历史快照，供面板的「历史 / 置顶」功能回看
    // （带上"这一楼是按第几个候选算的" + 正文指纹：一层 5 条候选 = 5 份记录 ✓）
    // ★ 2026-10-21：用 `judgeFloor`（补推时＝那一楼），不再是"最后一个正文层" ✓
    pushSnapshot(judgeFloor, judgeSwipe, judgeHash);

    // ★★ 2026-10-23：**lastRun 必须写在存候选记录之前** ——
    //   候选记录里存的是"整份状态"，而它要等 `state().lastRun` 更新才完整。
    //   原来这两句顺序反了（存记录 → 再写 lastRun）⇒ 每条候选快照都带着**上一轮**的
    //   `lastRun.ts`；恢复候选之后，"这一趟到底推演过没有"这个问题会把人骗过去 ✗
    //   （2026-10-23 就是被这个旧时间戳误导成"不是推演造成的"）
    state().lastRun = {
        ts: Date.now(),
        ok: true,
        error: null,
        updated,
        missed: misses.map(t => displayName(t)),
        usage: r.usage || null,
        // ★ 这一趟的「关闭原生思考」被接口拒了、已经去掉它重发过 ⇒ 记一笔给玩家看
        //   （勾了开关却没省到，必须说出来 —— 静默失效会让玩家以为省了 ✗）
        thinkDropped: r.thinkDropped === true,
    };
    // ★★ 把这一条候选的结果**存成它自己的记录**（有备选回复时每条记录都留着，
    //   不是每次都重新生成，除非手动重新生成推演 ✓）
    //   ⇒ 以后再切到这条候选，直接读它（`restoreCandidate`）⇒ 零调用、不烧 token ✓
    //   ⇒ 手动点「推演」= force 重算 ⇒ 覆盖它这一份 ✓
    try {
        setFloorCandidate(judgeFloor, judgeHash, { swipe: judgeSwipe });
    } catch (e) { console.warn('[Bodycord] 存候选记录失败', e); }

    // ★★ 预产期提醒 ——
    //   先从每个对象 d6 的「孕期」区间**掷定**预产期（只掷一次、掷完锁住 ✓），
    //   再按定下来的日期建/更新自动提醒（到那天由提醒气泡告诉玩家 ✓）
    try { ensureGestationDates(); } catch (e) { console.warn('[Bodycord] 掷定预产期失败', e); }
    try { syncDueAlerts(); } catch (e) { console.warn('[Bodycord] 同步预产期提醒失败', e); }
    commit();

    return { ok: true, updated, missed: misses.map(t => displayName(t)), usage: r.usage || null, log };
}
