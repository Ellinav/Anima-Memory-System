// 引入各个页面的管理器
import { initApiSettings } from "./scripts/api.js";
import { initStatusSettings, refreshStatusPanel } from "./scripts/status.js";
import {
  initSummarySettings,
  updateStatusInputs,
  refreshAutomationUI,
} from "./scripts/summary.js";
import {
  runSummarizationTask,
  getIsSummarizing,
  getSummarySettings,
} from "./scripts/summary_logic.js";
import { initRagSettings, clearLastRetrievalResult } from "./scripts/rag.js";
import {
  insertMemory,
  queryDual,
  setSwipeState,
  getLastRetrievalPayload,
} from "./scripts/rag_logic.js";
// @ts-ignore
import { initKnowledgeSettings } from "./scripts/knowledge.js";
import { initBm25Settings } from "./scripts/bm25.js";
import { initInterceptor } from "./scripts/interceptor.js";
import {
  clearRagEntry,
  clearKnowledgeEntry,
  syncRagSettingsToWorldbook,
} from "./scripts/worldbook_api.js";
import {
  getStatusSettings,
  getStatusFromMessage,
  handleStatusUpdate,
  cancelStatusTimer,
  initStatusMacro,
  handleGreetingSwipe,
  checkInitialGreetingStatus,
  checkReplyIntegrity,
  syncStatusToWorldBook,
  saveSettingsToCharacterCard,
} from "./scripts/status_logic.js";
import { initToolsSettings } from "./scripts/tools.js";
import { escapeHtml } from "./scripts/utils.js";
import { defaultStatusPrompts } from "./config/default_status_prompts.js";
import { defaultGCPrompts } from "./config/default_gc_prompts.js";
import { defaultRagStrategy } from "./config/default_rag_strategy.js";
import { defaultBeautifyTemplate } from "./config/default_beautify_template.js";

(function () {
  // 1. 定义基础外壳
  const shellHtml = `
    <div id="anima-overlay" class="anima-hidden">
        <div class="anima-header-bar">
            <div class="anima-brand" style="display: flex; align-items: center;">
                <div id="anima-toggle-sidebar"><i class="fa-solid fa-bars"></i></div>
                <span>Anima Memory System</span>
                <i id="anima-global-log-btn" class="fa-solid fa-scroll fa-fw" title="查看最终注入结果" style="cursor: pointer; margin-left: 15px; font-size: 1.15em; color: #a855f7; transition: all 0.2s; filter: drop-shadow(0 0 4px rgba(168, 85, 247, 0.4));"></i>
            </div>
            <div id="anima-close-btn" title="关闭"><i class="fa-solid fa-xmark"></i></div>
        </div>
        
        <div class="anima-main-layout">
            <div class="anima-sidebar" id="anima-sidebar">
                <div class="anima-nav-item active" data-tab="tab-api">
                    <i class="fa-solid fa-server fa-fw"></i> <span>API 设置</span>
                </div>
                <div class="anima-nav-item" data-tab="tab-summary">
                    <i class="fa-solid fa-clock-rotate-left fa-fw"></i> <span>总结与记录</span>
                </div>
                <div class="anima-nav-item" data-tab="tab-rag">
                    <i class="fa-solid fa-database fa-fw"></i> <span>向量检索</span>
                </div>
                <div class="anima-nav-item" data-tab="tab-bm25">
                    <i class="fa-solid fa-magnifying-glass-chart fa-fw"></i> <span>BM25 检索</span>
                </div>
                <div class="anima-nav-item" data-tab="tab-knowledge">
                    <i class="fa-solid fa-book-atlas fa-fw"></i> <span>知识库</span>
                </div>
                <div class="anima-nav-item" data-tab="tab-status">
                    <i class="fa-solid fa-table-list fa-fw"></i> <span>状态变量</span>
                </div>
                <div class="anima-nav-item" data-tab="tab-tools">
                    <i class="fa-solid fa-toolbox fa-fw"></i> <span>实验性功能</span>
                </div>
            </div>
            <div class="anima-content-area">
                <div id="tab-api" class="anima-tab-content active"></div>
                <div id="tab-status" class="anima-tab-content"></div>
                <div id="tab-knowledge" class="anima-tab-content"></div>
                <div id="tab-summary" class="anima-tab-content"></div>
                <div id="tab-rag" class="anima-tab-content"></div>
                <div id="tab-bm25" class="anima-tab-content"></div>
                <div id="tab-tools" class="anima-tab-content"></div>
            </div>
        </div>

        <div id="anima-global-log-modal" class="anima-modal anima-hidden">
             <div class="anima-modal-content" style="max-width: 800px; width: 90%;">
                <div class="anima-modal-header" style="display: flex; justify-content: space-between; align-items: center;">
                    <h3 style="margin: 0; font-size: 1.1em;"><i class="fa-solid fa-scroll"></i> 最终注入切片 (Merged Results)</h3>
                    <i id="anima-close-log-btn" class="fa-solid fa-xmark interactable" style="cursor: pointer; font-size: 1.2em;"></i>
                </div>
                <div id="anima-global-log-content" class="anima-modal-body">
                </div>
             </div>
        </div>
    </div>
    `;

  // 2. 注入 HTML 并初始化各模块
  function initPlugin() {
    if (document.getElementById("anima-overlay")) return;
    document.body.insertAdjacentHTML("beforeend", shellHtml);

    bindGlobalEvents();
    checkMobileState();

    initApiSettings();
    initStatusSettings();
    initSummarySettings();
    initRagSettings();
    initKnowledgeSettings();
    initBm25Settings();
    initInterceptor();
    initStatusMacro();
    initToolsSettings();

    window["animaTest"] = {
      insert: insertMemory,
      query: queryDual,
    };
    console.log("[Anima] RAG 测试工具已挂载，请输入 window.animaTest 查看");
    console.log("[Anima] Plugin initialized successfully.");
  }

  // 3. 全局事件绑定
  function bindGlobalEvents() {
    let isGreetingSyncPending = false;
    $("#anima-close-btn").on("click", () => {
      $("#anima-overlay").addClass("anima-hidden");
    });

    // 🟢 [新增] 悬停变色特效
    $("#anima-global-log-btn").hover(
      function () {
        $(this).css({
          color: "#d8b4fe",
          filter: "drop-shadow(0 0 6px rgba(216, 180, 254, 0.6))",
        });
      },
      function () {
        $(this).css({
          color: "#a855f7",
          filter: "drop-shadow(0 0 4px rgba(168, 85, 247, 0.4))",
        });
      },
    );

    // 🟢 [新增] 打开全局日志模态框
    $("#anima-global-log-btn").on("click", (e) => {
      e.stopPropagation();
      renderGlobalLogModal();
      $("#anima-global-log-modal").removeClass("anima-hidden");
    });

    // 🟢 [新增] 关闭全局日志模态框
    $("#anima-close-log-btn").on("click", () => {
      $("#anima-global-log-modal").addClass("anima-hidden");
    });

    // 🟢 [修改] 渲染核心逻辑
    function renderGlobalLogModal() {
      const payload = getLastRetrievalPayload();
      const container = $("#anima-global-log-content");
      container.empty();

      if (!payload) {
        container.html(
          "<div style='padding:20px; text-align:center; color:#94a3b8;'>暂无检索记录，请先触发一次对话或手动检索。</div>",
        );
        return;
      }

      const chatMerged = payload.merged_chat_results || [];
      const kbMerged = payload.merged_kb_results || [];

      // 如果完全没数据，直接返回
      if (chatMerged.length === 0 && kbMerged.length === 0) {
        container.html(
          "<div style='padding:20px; text-align:center; color:#94a3b8;'>本次检索未触发任何切片注入。</div>",
        );
        return;
      }

      // 🟢 1. 计算各项字数
      const getCharCount = (items) =>
        items.reduce(
          (sum, item) => sum + (item.text || item.content || "").length,
          0,
        );
      const chatLength = getCharCount(chatMerged);
      const kbLength = getCharCount(kbMerged);
      const totalLength = chatLength + kbLength;

      // 🟢 2. 顶部字数统计看板
      let html = `
        <div style="margin-bottom: 20px; padding: 12px; background: rgba(30, 41, 59, 0.8); border-radius: 6px; border: 1px solid #334155; color: #cbd5e1; font-size: 0.95em; display: flex; justify-content: space-around; flex-wrap: wrap; gap: 10px;">
            <span>💬 聊天记录: <strong style="color: #3b82f6;">${chatLength}</strong></span>
            <span>📚 知识库: <strong style="color: #8b5cf6;">${kbLength}</strong></span>
            <span>📝 注入总字数: <strong style="color: #e2e8f0; font-size: 1.1em;">${totalLength}</strong></span>
        </div>
      `;

      // 🟢 辅助渲染函数 (增强版：支持双重命中标识 + 详情子标题)
      const renderSection = (items, title, type) => {
        if (!items || items.length === 0) return "";

        // 提取各个原始结果池的 ID 集合 (用于交叉比对)
        const vecChatIds = new Set(
          (payload.vector_chat_results || []).map((i) =>
            String(i.index || i.id),
          ),
        );
        const bm25ChatIds = new Set(
          (payload.bm25_chat_results || []).map((i) => String(i.index || i.id)),
        );
        const vecKbIds = new Set(
          (payload.vector_kb_results || []).map((i) => String(i.index || i.id)),
        );
        const bm25KbIds = new Set(
          (payload.bm25_kb_results || []).map((i) => String(i.index || i.id)),
        );

        let sectionHtml = `<div style="margin-bottom: 20px;">
                <h4 style="margin: 0 0 10px 0; color: #cbd5e1; border-bottom: 1px solid #334155; padding-bottom: 4px;">${title} (${items.length})</h4>`;

        items.forEach((item) => {
          const uid = String(item.index || item.id);
          const isChat = type === "chat";

          // 交叉查验该切片存在于哪个池子中
          const isVector = isChat ? vecChatIds.has(uid) : vecKbIds.has(uid);
          const isBM25 = isChat ? bm25ChatIds.has(uid) : bm25KbIds.has(uid);

          // 颜色和文案配置
          const vecColor = isChat ? "#3b82f6" : "#8b5cf6"; // 聊矢蓝 / 知矢紫
          const bmColor = isChat ? "#10b981" : "#f59e0b"; // 聊B绿 / 知B琥珀
          const vecText = isChat ? "Chat Vector" : "KB Vector";
          const bmText = isChat ? "Chat BM25" : "KB BM25";

          let tagsHtml = "";
          let mainBorderColor = "#444";

          if (isVector) {
            tagsHtml += `<span style="color: ${vecColor}; font-weight: bold; margin-right: 6px;">[${vecText}]</span>`;
            mainBorderColor = vecColor;
          }
          if (isBM25) {
            tagsHtml += `<span style="color: ${bmColor}; font-weight: bold;">[${bmText}]</span>`;
            mainBorderColor = isVector ? "#0ea5e9" : bmColor;
          }

          if (!isVector && !isBM25) {
            const fallbackType = (item.type || "").toLowerCase();
            if (fallbackType === "bm25") {
              tagsHtml = `<span style="color: ${bmColor}; font-weight: bold;">[${bmText}]</span>`;
              mainBorderColor = bmColor;
            } else {
              tagsHtml = `<span style="color: ${vecColor}; font-weight: bold;">[${vecText}]</span>`;
              mainBorderColor = vecColor;
            }
          }

          const score =
            item.score !== undefined
              ? parseFloat(item.score).toFixed(3)
              : "N/A";
          const text = item.text || item.content || "内容为空";
          const wordCount = text.length;
          const sourceName =
            item.source || item._source_collection || "Unknown";

          // 🟢 构造详情行 (溯源与分片信息)
          let detailsHtml = "";
          if (isChat) {
            detailsHtml = `
                <div style="margin-bottom: 3px;">📦 库: <strong>${sourceName}</strong></div>
                <div>🔖 切片: <strong>#${uid}</strong> <span style="margin: 0 6px; color: #334155;">|</span> 🔠 字数: <strong>${wordCount}</strong></div>
              `;
          } else {
            const docName = item.doc_name || "未知文档";
            const chunkIndex =
              item.chunk_index !== undefined ? item.chunk_index : "N/A";
            detailsHtml = `
                <div style="margin-bottom: 3px;">📦 库: <strong>${sourceName}</strong> <span style="margin: 0 6px; color: #334155;">|</span> 📄 文档: <strong title="${escapeHtml(docName)}">${escapeHtml(docName.length > 20 ? docName.substring(0, 20) + "..." : docName)}</strong></div>
                <div>🧩 Chunk: <strong>#${chunkIndex}</strong> <span style="margin: 0 6px; color: #334155;">|</span> 🔠 字数: <strong>${wordCount}</strong></div>
              `;
          }

          sectionHtml += `
                    <div style="border-left: 4px solid ${mainBorderColor}; padding: 10px; margin-bottom: 8px; background: rgba(15, 23, 42, 0.6); border-radius: 4px; border-right: 1px solid #1e293b; border-top: 1px solid #1e293b; border-bottom: 1px solid #1e293b;">
                        <div style="display: flex; justify-content: space-between; font-size: 0.85em; margin-bottom: 6px;">
                            <div>${tagsHtml}</div>
                            <span style="color: #64748b;">Score: ${score}</span>
                        </div>
                        <div style="font-size: 0.8em; color: #94a3b8; margin-bottom: 8px; padding-bottom: 6px; border-bottom: 1px dashed #334155;">
                            ${detailsHtml}
                        </div>
                        <div style="font-size: 0.9em; color: #e2e8f0; white-space: pre-wrap; line-height: 1.4;">${text}</div>
                    </div>
                `;
        });
        sectionHtml += `</div>`;
        return sectionHtml;
      };

      html += renderSection(chatMerged, "💬 聊天检索最终切片", "chat");
      html += renderSection(kbMerged, "📚 知识库检索最终切片", "kb");

      container.html(html);
    }

    $("#anima-toggle-sidebar").on("click", () => {
      $("#anima-sidebar").toggleClass("collapsed");
    });

    $(".anima-nav-item").on("click", function () {
      $(".anima-nav-item").removeClass("active");
      $(".anima-tab-content").removeClass("active");

      $(this).addClass("active");
      const tabId = $(this).data("tab");
      $(`#${tabId}`).addClass("active");

      if (window.innerWidth <= 768) {
        $("#anima-sidebar").addClass("collapsed");
      }
    });

    window.addEventListener("resize", () => {
      if (
        window.innerWidth > 768 &&
        $("#anima-sidebar").hasClass("collapsed")
      ) {
        // 视情况决定是否要在变大时自动展开
      }
    });

    const context = SillyTavern.getContext();
    if (context && context.eventSource) {
      // 🟢 1. 确保 debounceTimer 定义在这一层，让下面所有事件都能访问到
      let debounceTimer = null;
      let isGenerationActive = false;
      let preSwipeContent = null;
      const triggerAutomationCheck = (source, customDelay = 1000) => {
        // 先做廉价的状态判断：生成中/总结中不再读取并补全 summary 配置。
        // 这让渲染事件在生成期间走最轻的路径（无 getContext/设置补全开销）。
        if (isGenerationActive) {
          console.log(
            `[Anima] 🔒 生成进行中，忽略来自 ${source} 的自动化请求。`,
          );
          return;
        }

        if (getIsSummarizing()) {
          // console.log(`[Anima] Ignored ${source}: Task already running.`);
          return;
        }

        const settings = getSummarySettings();
        if (!settings || !settings.auto_run) return;

        if (debounceTimer) clearTimeout(debounceTimer);

        debounceTimer = setTimeout(() => {
          console.log(
            `[Anima] Triggering automation check from ${source} (Delay: ${customDelay}ms)...`,
          );
          runSummarizationTask();
        }, customDelay);
      };

      let chatGeneration = 0;
      let initialSummaryTimer;
      let initCheckInterval;
      // --- 聊天切换事件 ---
      context.eventSource.on("chat_id_changed", async (chatId) => {
        const generation = ++chatGeneration;
        const isCurrent = () => generation === chatGeneration;
        clearTimeout(debounceTimer);
        clearTimeout(initialSummaryTimer);
        clearInterval(initCheckInterval);
        console.log("[Anima] Chat Changed to:", chatId || "None (Closed)");
        isGreetingSyncPending = true;
        // 1. 既然聊天变了（无论是换人还是关闭），RAG 缓存和配置必须“全量刷新”
        try {
          await clearRagEntry();
          if (!isCurrent()) return;
          await clearKnowledgeEntry();
        } catch (e) {
          console.warn(
            "[Anima] Failed to clear Worldbook entries on chat change:",
            e,
          );
        }

        if (!isCurrent()) return;
        clearLastRetrievalResult();
        initRagSettings();

        if (chatId) {
          try {
            const context = SillyTavern.getContext();
            const charId = context.characterId;
            const character = context.characters[charId];

            // 1. 获取角色卡里存的“原始条目”
            const rawRules =
              character?.data?.extensions?.anima_prompt_config || [];

            // 2. 定义什么是“占位/模板条目”
            const isBoilerplate = (rule) => {
              if (rule.type === "char_info" || rule.type === "user_info")
                return true;
              if (
                rule.content === "{{status}}" ||
                rule.content === "{{chat_context}}"
              )
                return true;
              return false;
            };

            // 3. 过滤掉所有模板条目
            const customRules = rawRules.filter((rule) => !isBoilerplate(rule));

            // 如果没有自定义干货内容
            if (customRules.length === 0) {
              console.log(
                "[Anima] 🌀 检测到空预设，正在注入预设并检查全局破限...",
              );

              // 1. 深拷贝默认预设，防止修改原始模块变量
              let finalPrompts = JSON.parse(
                JSON.stringify(defaultStatusPrompts),
              );

              // 2. 获取全局设置 (从 status_logic 引入的 getStatusSettings)
              const globalSettings = getStatusSettings() || {};
              const universalJailbreak =
                globalSettings.universal_status_jailbreak;

              // 3. 如果全局设置里有内容，则替换默认预设中的“✨破限词”
              if (universalJailbreak) {
                const jailbreakIndex = finalPrompts.findIndex(
                  (p) => p.title === "✨破限词",
                );
                if (jailbreakIndex !== -1) {
                  finalPrompts[jailbreakIndex].content = universalJailbreak;
                  console.log("[Anima] 🔗 已应用全局通用状态破限词。");
                }
              }

              // 4. 执行物理保存到角色卡
              await saveSettingsToCharacterCard(
                "anima_prompt_config",
                finalPrompts,
              );

              // 5. 同步到前端内存
              if (character && character.data) {
                if (!character.data.extensions) character.data.extensions = {};
                character.data.extensions.anima_prompt_config = finalPrompts;
              }

              console.log(
                "[Anima] ✅ 默认预设（含全局破限检查）已覆盖当前角色卡。",
              );
            } else {
              console.log(
                "[Anima] ⚡ 角色卡已有自定义预设条目，跳过自动加载。",
              );
            }
          } catch (e) {
            console.error("[Anima] ❌ 自动预设注入异常:", e);
          }
          if (!isCurrent()) return;

          try {
            const context = SillyTavern.getContext();
            const charId = context.characterId;
            const character = context.characters[charId];

            // 1. 获取角色卡里存的 GC “原始条目”
            const rawGCRules =
              character?.data?.extensions?.anima_gc_prompts || [];

            // 2. 定义 GC 面板的“占位/模板条目” (通过 type 识别)
            const isGCBoilerplate = (rule) => {
              const boilerplateTypes = [
                "char_info",
                "user_info",
                "status_placeholder",
                "chat_context_placeholder",
              ];
              return boilerplateTypes.includes(rule.type);
            };

            // 3. 过滤掉所有模板条目
            const customGCRules = rawGCRules.filter(
              (rule) => !isGCBoilerplate(rule),
            );

            // 如果没有自定义干货内容
            if (customGCRules.length === 0) {
              console.log(
                "[Anima] 🌀 检测到角色卡【校准预设】仅含模板条目或为空，正在注入 default_gc_prompts.js...",
              );

              if (
                Array.isArray(defaultGCPrompts) &&
                defaultGCPrompts.length > 0
              ) {
                // 深拷贝，避免污染原始模块数据
                let finalGCPrompts = JSON.parse(
                  JSON.stringify(defaultGCPrompts),
                );

                // 检查全局设置中的通用破限词
                const globalSettings = getStatusSettings() || {};
                const universalJailbreak =
                  globalSettings.universal_status_jailbreak;

                if (universalJailbreak) {
                  const jailbreakIndex = finalGCPrompts.findIndex(
                    (p) => p.title === "✨破限词",
                  );
                  if (jailbreakIndex !== -1) {
                    finalGCPrompts[jailbreakIndex].content = universalJailbreak;
                    console.log(
                      "[Anima] 🔗 已为【校准预设】应用全局通用状态破限词。",
                    );
                  }
                }

                // 4. 执行物理保存到角色卡 (注意键名是 anima_gc_prompts)
                await saveSettingsToCharacterCard(
                  "anima_gc_prompts",
                  finalGCPrompts,
                );

                // 5. 🔥强制更新前端内存对象
                if (character && character.data) {
                  if (!character.data.extensions)
                    character.data.extensions = {};
                  character.data.extensions.anima_gc_prompts = finalGCPrompts;
                }

                console.log(
                  "[Anima] ✅ 默认【校准预设】已成功加载并覆盖当前角色卡。",
                );
              }
            } else {
              console.log(
                "[Anima] ⚡ 角色卡已有自定义【校准预设】条目，跳过自动加载。",
              );
            }
          } catch (e) {
            console.error("[Anima] ❌ GC 预设自动注入异常:", e);
          }
          if (!isCurrent()) return;

          try {
            const context = SillyTavern.getContext();
            const charId = context.characterId;
            const character = context.characters[charId];

            // 1. 获取角色卡里存的 RAG 原始设置
            const rawRagSettings =
              character?.data?.extensions?.anima_rag_settings;

            // 2. 检查是否为空 (完全不存在，或键的数量为 0)
            const isEmptyRag =
              !rawRagSettings || Object.keys(rawRagSettings).length === 0;

            if (isEmptyRag) {
              console.log(
                "[Anima] 🌀 检测到角色卡无【检索策略】，正在注入 default_rag_strategy.js...",
              );

              if (
                defaultRagStrategy &&
                Object.keys(defaultRagStrategy).length > 0
              ) {
                // 深拷贝防污染
                let finalRagStrategy = JSON.parse(
                  JSON.stringify(defaultRagStrategy),
                );

                // 3. 执行物理保存到角色卡 (对应键名是 anima_rag_settings)
                await saveSettingsToCharacterCard(
                  "anima_rag_settings",
                  finalRagStrategy,
                );

                // 4. 🔥强制更新前端内存对象
                if (character && character.data) {
                  if (!character.data.extensions)
                    character.data.extensions = {};
                  character.data.extensions.anima_rag_settings =
                    finalRagStrategy;
                }

                console.log(
                  "[Anima] ✅ 默认【检索策略】已成功加载并覆盖当前角色卡。",
                );

                // 5. 🔄 关键步骤：因为上面已经执行过一次 initRagSettings() 读取了空数据，
                // 既然现在我们给角色卡塞入了新数据，必须让 RAG 面板重新渲染一次！
                if (typeof initRagSettings === "function") {
                  initRagSettings();
                }
              }
            } else {
              console.log("[Anima] ⚡ 角色卡已有【检索策略】，跳过自动加载。");
            }
          } catch (e) {
            console.error("[Anima] ❌ RAG 策略自动注入异常:", e);
          }
          if (!isCurrent()) return;

          try {
            const context = SillyTavern.getContext();
            const charId = context.characterId;
            const character = context.characters[charId];

            // 1. 获取角色卡里存的美化原始数据
            const rawBeautify =
              character?.data?.extensions?.anima_beautify_template;

            // 2. 检查模板是否缺失或为空字符串
            if (
              !rawBeautify ||
              !rawBeautify.template ||
              rawBeautify.template.trim() === ""
            ) {
              console.log(
                "[Anima] 🌀 检测到角色卡无美化模板，正在开启并注入默认美化...",
              );

              if (defaultBeautifyTemplate && defaultBeautifyTemplate.template) {
                const finalTemplate = defaultBeautifyTemplate.template;

                // 3. 执行物理保存到角色卡 (对应键名是 anima_beautify_template)
                await saveSettingsToCharacterCard("anima_beautify_template", {
                  template: finalTemplate,
                });
                if (!isCurrent()) return;

                // 4. 🔥 核心：不仅注入模板，还要强制开启该角色的美化开关
                // 我们通过更新内存中的当前设置并保存到 extensionSettings 来实现
                const currentSettings = getStatusSettings();
                if (!currentSettings.beautify_settings)
                  currentSettings.beautify_settings = {};
                currentSettings.beautify_settings.enabled = true;
                currentSettings.beautify_settings.template = finalTemplate;

                // 调用 status_logic.js 里的保存函数存入全局/扩展设置
                import("./scripts/status_logic.js").then((m) =>
                  isCurrent() && m.saveStatusSettings(currentSettings),
                );

                // 5. 立即同步到前端内存对象
                if (character && character.data) {
                  if (!character.data.extensions)
                    character.data.extensions = {};
                  character.data.extensions.anima_beautify_template = {
                    template: finalTemplate,
                  };
                }

                console.log(
                  "[Anima] ✅ 默认美化已成功加载、开启并保存至角色卡。",
                );

                // 6. 🔄 刷新 UI：如果状态面板已经打开，触发一次初始化以同步显示
                if (typeof initStatusSettings === "function") {
                  initStatusSettings();
                }
              }
            } else {
              console.log("[Anima] ⚡ 角色卡已有美化模板，加载原有设置。");
            }
          } catch (e) {
            console.error("[Anima] ❌ 美化预设自动注入异常:", e);
          }

          try {
            // 这里不传参，让它按默认逻辑读取 (有卡读卡，没卡读全局)
            if (!isCurrent()) return;
            await syncStatusToWorldBook();
            console.log("[Anima] 状态注入条目已同步");
          } catch (e) {
            console.warn("[Anima] 状态注入同步失败:", e);
          }
          try {
            // 自动将目前的聊天总结/知识库条目设置应用到当前聊天世界书
            if (!isCurrent()) return;
            await syncRagSettingsToWorldbook();
            console.log("[Anima] RAG与知识库注入配置已自动同步至世界书");
          } catch (e) {
            console.warn("[Anima] RAG注入同步失败:", e);
          }
          if (!isCurrent()) return;
          toastr.success("Anima 记忆系统已就绪!");
        }

        // 2. 延时刷新 UI 与 初始状态检查 (维持原有状态变量逻辑)
        let attempts = 0;
        const maxAttempts = 10;

        initCheckInterval = setInterval(() => {
          attempts++;

          if (attempts === 1) {
            initStatusSettings();
            updateStatusInputs();
            refreshStatusPanel();
            refreshAutomationUI();
          }

          if (!chatId) {
            clearInterval(initCheckInterval);
            return;
          }

          const isReady = checkInitialGreetingStatus();

          if (isReady || attempts >= maxAttempts) {
            clearInterval(initCheckInterval);
          }
        }, 500);

        if (chatId) {
          initialSummaryTimer = setTimeout(() => runSummarizationTask(), 2000);
        }
      });

      context.eventSource.on("chat_deleted", async (chatName) => {
        if (!chatName) return;
        console.log(`[Anima] 监听到聊天删除: ${chatName}`);

        try {
          // 1. 获取当前所有世界书名称
          // 根据 d.ts，这是一个同步函数，返回 string[]
          const allWorldbooks = window.TavernHelper.getWorldbookNames();

          // 2. 检查是否存在同名世界书
          // 你的逻辑是：默认情况下插件生成的世界书名称 = 聊天文件名称
          if (allWorldbooks.includes(chatName)) {
            // 3. 弹出确认框 (使用原生 confirm 简单直接，或者你可以封装更好看的 UI)
            const shouldDelete = confirm(
              `[Anima] 检测到聊天文件 "${chatName}" 已被删除。\n\n检测到存在同名的世界书/记忆数据库，是否一并删除？\n(此操作不可恢复)`,
            );

            if (shouldDelete) {
              // 4. 调用接口删除世界书
              // 根据 d.ts，这是一个 Promise，返回 boolean
              const success =
                await window.TavernHelper.deleteWorldbook(chatName);

              if (success) {
                toastr.success(`已自动删除关联世界书: ${chatName}`);
                console.log(`[Anima] 关联世界书已删除: ${chatName}`);
              } else {
                toastr.warning(
                  `删除世界书失败，可能文件已被占用或不存在: ${chatName}`,
                );
              }
            } else {
              console.log("[Anima] 用户取消删除关联世界书。");
            }
          } else {
            console.log(
              `[Anima] 未找到名为 "${chatName}" 的同名世界书，跳过删除流程。`,
            );
          }
        } catch (e) {
          console.error("[Anima] 处理聊天删除事件时出错:", e);
        }
        const deletionGeneration = chatGeneration;
        setTimeout(() => {
          if (deletionGeneration !== chatGeneration) return;
          const { chat, chatId } = SillyTavern.getContext();
          if (chatId && chat.length === 1 && !chat[0].is_user && !chat[0].is_system) {
            console.log(
              "[Anima] ♻️ 检测到聊天删除后的新窗口，强制执行开场白同步...",
            );

            // 3. 既然是强制触发，我们手动管理一下锁 (虽然 handleGreetingSwipe 内部有去重，但为了保险)
            isGreetingSyncPending = false; // 关锁，防止触发 render 监听器的死循环

            // 4. 直接执行同步
            handleGreetingSwipe(true);
          }
        }, 800); // 稍微延时一点，确保 ST 的 UI 切换动作完全结束
      });

      // --- 用户消息上屏 ---
      context.eventSource.on("user_message_rendered", async (messageId) => {
        if (getIsSummarizing()) return;
        // 🔥【新增】: 零容忍清洗。User 楼层绝对不允许持有 anima_data。
        // 哪怕是 ST 核心或其他插件写进去的，只要是 User，一律删。
        try {
          const targetId = messageId || -1;
          let latestId = targetId;
          const msgs = window.TavernHelper.getChatMessages(-1);
          if (msgs && msgs.length) {
            latestId = msgs[0].message_id;
          }

          // 如果该消息距离最新消息超过 5 层，直接视为历史消息，跳过繁重的变量检查
          if (latestId - targetId > 5) {
            // 仅触发自动化检查（带防抖），跳过清洗逻辑
            triggerAutomationCheck("user_message_rendered (history)", 2500);
            return;
          }

          const vars = window.TavernHelper.getVariables({
            type: "message",
            message_id: targetId,
          });

          if (vars && vars.anima_data) {
            console.warn(
              `[Anima] 🧹 发现 User 楼层(#${targetId}) 被非法注入变量，正在执行【瞬杀】...`,
            );
            const clean = { ...vars };
            delete clean.anima_data;

            await window.TavernHelper.replaceVariables(clean, {
              type: "message",
              message_id: targetId,
            });

            // 🔥【新增】: 杀完之后，告诉 UI 赶紧刷新，不要显示脏数据了
            window.dispatchEvent(
              new CustomEvent("anima:status_updated", {
                detail: { msgId: targetId, reason: "user_cleanup" },
              }),
            );

            console.log("[Anima] ✅ User 楼层已净化并通知 UI 刷新。");
          }
        } catch (e) {
          console.warn("[Anima] User净化失败:", e);
        }

        // ... 原有的 triggerAutomationCheck 代码保持不变 ...
        triggerAutomationCheck("user_message_rendered", 2500);
      });

      let statusDebounceTimer = null;

      // --- AI 消息上屏 ---
      context.eventSource.on("character_message_rendered", (messageId) => {
        if (getIsSummarizing()) return;
        triggerAutomationCheck("character_message_rendered", 1000);
        if (Number(messageId) === 0 && isGreetingSyncPending) {
          console.log("[Anima] 🟢 捕获到开场白渲染，且处于待同步状态...");

          let attempt = 0;
          const maxAttempts = 20;

          const trySyncGreeting = () => {
            // 如果在重试过程中，锁被外部关闭了（比如用户切走了），则停止
            if (!isGreetingSyncPending) return;

            attempt++;

            const charData = window.TavernHelper.getCharData("current");
            const layer0 = window.TavernHelper.getChatMessages(0);

            if (
              charData &&
              charData.name &&
              layer0 &&
              layer0.length > 0 &&
              layer0[0].message
            ) {
              console.log(`[Anima] ✅ 核心数据就绪，执行初始同步！`);

              // 🛑【关键】: 立即关锁！防止后续的 UI 刷新再次触发此逻辑
              isGreetingSyncPending = false;

              // 执行同步
              handleGreetingSwipe(true);
            } else {
              if (attempt < maxAttempts) {
                setTimeout(trySyncGreeting, 250);
              } else {
                console.warn("[Anima] ❌ 初始化同步超时，放弃。");
                // 超时也关锁，避免无意义的资源消耗
                isGreetingSyncPending = false;
              }
            }
          };

          setTimeout(trySyncGreeting, 200);
        }
      });

      let wasGenerationStopped = false;

      context.eventSource.on("generation_started", async (type, arg1, arg2) => {
        console.log("[Anima Debug] Generation Started Type:", type);

        // 🟢 [新增] 核心逻辑：设置 RAG 的重绘状态
        // 只要 type 是 "swipe"，我们就标记为 true
        if (typeof setSwipeState === "function") {
          const isSwipe = type === "swipe";
          setSwipeState(isSwipe);
        }

        if (type === "swipe") {
          const msgs = window.TavernHelper.getChatMessages(-1);
          if (msgs && msgs.length > 0) {
            preSwipeContent = msgs[0].message;
          }
          setTimeout(() => {
            refreshStatusPanel();
          }, 50);
        } else {
          // 如果是普通生成，重置该变量
          preSwipeContent = null;
        }

        const isDryRun = arg1 === true || arg2 === true;
        if (isDryRun) {
          return;
        }
        isGenerationActive = true;

        try {
          const msgs = window.TavernHelper.getChatMessages(-1);
          if (msgs && msgs.length > 0) {
            const userMsg = msgs[0];

            // 再次确认是 User
            const isUser =
              userMsg.is_user ||
              userMsg.role === "user" ||
              String(userMsg.name).toLowerCase() === "you";

            if (isUser) {
              const vars = window.TavernHelper.getVariables({
                type: "message",
                message_id: userMsg.message_id,
              });

              // 只要有 anima_data，不管是不是一样的，直接删
              if (vars && vars.anima_data) {
                console.warn(
                  `[Anima] 🛑 发现 User 楼层(#${userMsg.message_id}) 携带脏数据，强制清除！`,
                );
                const cleanVars = { ...vars };
                delete cleanVars.anima_data;

                // 注意：这里虽然在事件里用 await 可能阻塞不了 ST 核心，但值得一试
                await window.TavernHelper.replaceVariables(cleanVars, {
                  type: "message",
                  message_id: userMsg.message_id,
                });
                window.dispatchEvent(
                  new CustomEvent("anima:status_updated", {
                    detail: {
                      msgId: userMsg.message_id,
                      reason: "pre_gen_cleanup",
                    },
                  }),
                );
              }
            }
          }
        } catch (e) {
          console.warn("[Anima] 净化逻辑异常:", e);
        }

        console.log("[Anima] 🔒 生成开始，锁定自动化触发器。");
        if (debounceTimer) {
          console.log("[Anima] 🚨 生成开始，强制取消挂起的自动化检查定时器。");
          clearTimeout(debounceTimer);
          debounceTimer = null;
        }

        if (swipeCheckTimer) {
          console.log(
            "[Anima] 检测到真实生成 (Regenerate)，取消开场白状态注入。",
          );
          clearTimeout(swipeCheckTimer);
          swipeCheckTimer = null;
        }
        // B. 有效生成开始：重置中断状态
        wasGenerationStopped = false;

        // C. 取消上一轮的倒计时 (如果有)
        console.log("[Anima] 🚨 检测到新请求，重置状态标志并取消倒计时。");
        cancelStatusTimer(true);
      });

      context.eventSource.on("generation_stopped", () => {
        console.log("[Anima] 🛑 用户手动取消了生成 (Generation Stopped)");
        wasGenerationStopped = true;
        isGenerationActive = false;
        // 既然停止了，自然也要取消倒计时（虽然此时通常还没开始倒计时，但作为防御）
        cancelStatusTimer(true);
      });
      // --- 生成结束 (最可靠的触发点) ---
      // 建议：与其监听 character_message_rendered (可能会在编辑消息时多次触发)
      // 不如重点监听 generation_ended，这是 AI 回复完成的确切时间点
      context.eventSource.on("generation_ended", async () => {
        if (typeof setSwipeState === "function") {
          setSwipeState(false);
        }
        isGenerationActive = false;
        if (wasGenerationStopped) {
          console.log("[Anima] ⚠️ 检测到生成被中断，跳过所有自动化流程。");
          return;
        }

        // 等待 ST 完成数组更新
        await new Promise((resolve) => setTimeout(resolve, 50));

        const latestMsgs = window.TavernHelper.getChatMessages(-1);
        if (!latestMsgs || latestMsgs.length === 0) {
          console.warn("[Anima] ⚠️ 无法获取最新消息，跳过检查。");
          return;
        }

        const lastMsg = latestMsgs[0];

        // 如果成功生成，latestMsgs[0]是AI，latestMsgs[1]是User
        // 如果生成失败，latestMsgs[0]是User
        // 我们通通扫描一遍最近的2条消息，只要发现 User 带着 anima_data 就干掉

        try {
          const checkQueue = latestMsgs.slice(0, 2); // 检查最近两条
          for (const msg of checkQueue) {
            const isUser =
              msg.is_user ||
              msg.role === "user" ||
              String(msg.name).toLowerCase() === "you";
            if (isUser) {
              const vars = window.TavernHelper.getVariables({
                type: "message",
                message_id: msg.message_id,
              });
              if (
                vars &&
                vars.anima_data &&
                Object.keys(vars.anima_data).length > 0
              ) {
                console.warn(
                  `[Anima] 🧹 生成结束：检测到 User 楼层(#${msg.message_id}) 脏数据，执行清理。`,
                );
                const clean = JSON.parse(JSON.stringify(vars));
                delete clean.anima_data;
                await window.TavernHelper.replaceVariables(clean, {
                  type: "message",
                  message_id: msg.message_id,
                });
              }
            }
          }
        } catch (e) {
          console.warn("[Anima] 回溯净化失败:", e);
        }

        // 1. 判断是否为 AI 消息
        // 兼容性写法：检查 role 或 is_user 状态
        const isAi = lastMsg.role === "assistant" || lastMsg.is_user === false;

        // 🔴【核心修复点】如果最新的消息不是 AI (说明生成失败被回滚了)，直接终止！
        if (!isAi) {
          console.log("[Anima] 🛑 最新消息不是 Assistant (生成出错回滚)。");

          // 🚑 检查当前 User 楼层是否莫名其妙带上了变量
          try {
            const ghostVars = window.TavernHelper.getVariables({
              type: "message",
              message_id: lastMsg.message_id,
            });

            if (
              ghostVars &&
              ghostVars.anima_data &&
              Object.keys(ghostVars.anima_data).length > 0
            ) {
              console.warn(
                "[Anima] 🧹 捕获到 User 楼层的幽灵变量 (Ghost Data)！正在执行强制净化...",
              );

              // 💥 强制清空该楼层的 anima_data
              // 注意：这里我们只清空 anima_data，保留其他可能的插件数据
              // 如果你想彻底清空，传 {} 即可，但下面的写法更安全
              const cleanData = { ...ghostVars };
              delete cleanData.anima_data;

              await window.TavernHelper.replaceVariables(cleanData, {
                type: "message",
                message_id: lastMsg.message_id,
              });
              refreshStatusPanel();
              console.log("[Anima] ✅ 净化完成，User 楼层已恢复纯净。");
              if (window.toastr)
                window.toastr.info("已自动清理异常残留的变量数据");
            } else {
              console.log("[Anima] ✅ User 楼层干净，无异常。");
            }
          } catch (e) {
            console.error("[Anima] 净化过程出错:", e);
          }

          return; // ⛔ 终止后续流程
        }

        if (preSwipeContent !== null) {
          // 检查内容是否回滚（即内容没变）
          if (lastMsg.message === preSwipeContent) {
            console.warn("[Anima] 🛑 检测到 Swipe 失败/取消，内容已回滚。");

            // 1. 消费掉状态
            preSwipeContent = null;

            // 2. 🔥 强制 ST 重绘该楼层 🔥
            try {
              console.log("[Anima] 🔄 正在强制刷新 UI 以修复状态栏显示...");
              await window.TavernHelper.setChatMessages([
                {
                  message_id: lastMsg.message_id,
                },
              ]);
            } catch (e) {
              console.warn("[Anima] 强制刷新失败:", e);
            }

            return; // ⛔ 终止后续的状态更新流程 (Status Update)
          }
          // 内容变了，说明 Swipe 成功，重置变量并继续向下执行
          preSwipeContent = null;
        }

        if (isAi) {
          try {
            const ghostVars = window.TavernHelper.getVariables({
              type: "message",
              message_id: lastMsg.message_id,
            });

            if (ghostVars && ghostVars.anima_data) {
              console.warn(
                `[Anima] 👻 捕获 AI 楼层(#${lastMsg.message_id}) 的幽灵数据，执行无条件斩杀。`,
              );

              const cleanData = { ...ghostVars };
              delete cleanData.anima_data;

              await window.TavernHelper.replaceVariables(cleanData, {
                type: "message",
                message_id: lastMsg.message_id,
              });

              // 🔥【新增】: 关键！通知 UI 刚才的数据是假的，现在它是白板了
              // UI 收到这个事件后，会重绘，发现当前楼层无数据 -> 显示“未同步/红色感叹号”
              window.dispatchEvent(
                new CustomEvent("anima:status_updated", {
                  detail: {
                    msgId: lastMsg.message_id,
                    reason: "ghost_cleanup",
                  },
                }),
              );

              console.log("[Anima] ✅ AI 楼层已重置为白板状态并通知 UI。");
            }
          } catch (e) {
            console.warn("[Anima] 斩杀失败:", e);
          }
        }
        // 2. 只有确认是 AI 后，才检查完整性
        // (之前的代码里 checkReplyIntegrity 如果不在 isAi 块里会报错，现在安全了)
        console.log(
          `[Anima Debug] 完整性检查: ID=${lastMsg.message_id}, 长度=${lastMsg.message?.length || 0}`,
        );

        if (!checkReplyIntegrity(lastMsg.message)) {
          console.warn(
            "[Anima] 🛑 主模型回复未通过完整性检查(过短或截断)，停止自动更新状态。",
          );
          return;
        }

        console.log(
          "[Anima] Generation ended (Success). Triggering automation...",
        );

        // --- 1. 原有的 RAG 清理逻辑 (保留) ---
        await clearRagEntry();
        await clearKnowledgeEntry();

        // --- 2. 原有的总结自动化逻辑 (保留) ---
        triggerAutomationCheck("generation_ended", 1000);

        // --- 3. 新的状态更新逻辑 (保留) ---
        try {
          await handleStatusUpdate(); // 执行逻辑层更新
        } catch (e) {
          console.error("[Anima] Post-generation status update failed:", e);
        }
      });

      context.eventSource.on("message_edited", (payload) => {
        // payload 通常是 messageId
        console.log("[Anima] 检测到消息编辑，ID:", payload);
        // 未来可以在这里调用 status_logic 里的 checkAndShowRefreshButton(payload)
      });
      // --- 开场白切换监听 (Message Swiped) ---
      let swipeCheckTimer = null;

      context.eventSource.on("message_swiped", (msgId) => {
        if (msgId !== 0) return;
        // console.log("[Anima] Swipe detected on Layer 0...");

        if (swipeCheckTimer) clearTimeout(swipeCheckTimer);

        // 延迟 500ms 执行，如果在中途检测到“真实生成”，则会被取消
        swipeCheckTimer = setTimeout(() => {
          handleGreetingSwipe(false); // false = 显示 Toast
          swipeCheckTimer = null;
        }, 500);
      });
    }
  }

  // 4. 手机端状态检查
  function checkMobileState() {
    if (window.innerWidth <= 768) {
      $("#anima-sidebar").addClass("collapsed");
    } else {
      $("#anima-sidebar").removeClass("collapsed");
    }
  }

  // 5. 添加入口按钮
  function addExtensionButton() {
    const menuId = "extensionsMenu";
    const menu = document.getElementById(menuId);
    // 如果菜单还没加载出来，稍微等一下
    if (!menu) {
      setTimeout(addExtensionButton, 500);
      return;
    }
    if (document.getElementById("anima-wand-btn")) return;

    const container = document.createElement("div");
    container.className = "extension_container interactable";
    container.innerHTML = `
            <div id="anima-wand-btn" class="list-group-item flex-container flexGap5 interactable" title="Anima 记忆系统">
                <div class="fa-fw fa-solid fa-brain extensionsMenuExtensionButton" style="color: #10b981;"></div>
                <span>Anima 记忆系统</span>
            </div>
        `;
    container.addEventListener("click", () => {
      $("#anima-overlay").removeClass("anima-hidden");
    });
    menu.appendChild(container);
  }

  // 缓存"自动探测成功"的插件根目录，避免每次加载依赖都遍历全部 <script>。
  // 探测失败时仍每次重试，保持原有回退行为。
  let cachedExtensionBasePath = null;

  /**
   * 获取当前插件的根目录路径
   * 基于 document.currentScript (如果同步加载) 或推断
   */
  function getExtensionBasePath() {
    if (cachedExtensionBasePath) return cachedExtensionBasePath;

    // 1. 尝试在已加载的脚本中查找包含当前插件名的路径
    const scripts = document.querySelectorAll("script");
    const targetFolder = "Anima-Memory-System"; // <--- 这里必须匹配你的文件夹名

    for (const script of scripts) {
      if (script.src && script.src.includes(`/${targetFolder}/index.js`)) {
        cachedExtensionBasePath = script.src.replace("/index.js", "/");
        return cachedExtensionBasePath;
      }
    }

    // 2. 如果自动检测失败，使用正确的硬编码路径
    console.warn(`[Anima] 路径自动检测失败，使用默认路径: ${targetFolder}`);
    return `scripts/extensions/third-party/${targetFolder}/`;
  }

  /**
   * 动态加载本地库文件
   */
  function loadLocalLibrary(relativePath) {
    return new Promise((resolve, reject) => {
      const basePath = getExtensionBasePath();
      // 确保路径拼接正确，去除多余的斜杠
      const finalUrl =
        basePath.replace(/\/$/, "") + "/" + relativePath.replace(/^\//, "");

      console.log(`[Anima] 正在加载依赖: ${finalUrl}`);

      const script = document.createElement("script");
      script.src = finalUrl;
      script.onload = () => {
        console.log(`[Anima] ✅ 库加载成功: ${relativePath}`);
        resolve();
      };
      script.onerror = (e) => {
        console.error(`[Anima] ❌ 本地库加载失败 (404): ${finalUrl}`);
        console.error(
          `请检查：文件是否位于 C:\\AI\\SillyTavern\\public\\scripts\\extensions\\third-party\\Anima-Memory-System\\lib\\${relativePath}`,
        );
        resolve();
      };
      document.head.appendChild(script);
    });
  }

  async function startAnima() {
    console.log("[Anima] 正在启动...");

    // 1. 加载依赖库（js-yaml 与 zod 相互独立，并行拉取以缩短启动等待）
    // 只有当 window 对象上没有这些库时才加载
    const dependencyLoads = [];
    if (typeof window.jsyaml === "undefined") {
      dependencyLoads.push(loadLocalLibrary("lib/js-yaml.min.js"));
    } else {
      console.log("[Anima] js-yaml 已存在，跳过加载。");
    }

    if (typeof window.z === "undefined") {
      dependencyLoads.push(loadLocalLibrary("lib/zod.min.js"));
    } else {
      console.log("[Anima] Zod 已存在，跳过加载。");
    }

    // loadLocalLibrary 在 404 时也 resolve，因此这里不会因单个依赖失败而中断
    await Promise.all(dependencyLoads);

    // 2. 初始化插件
    initPlugin();
    addExtensionButton();
  }

  /**
   * 轮询检测 TavernHelper 是否就绪
   */
  function waitForTavernHelper(retryCount = 0) {
    const MAX_RETRIES = 30;

    if (typeof window.TavernHelper !== "undefined") {
      console.log("[Anima] TavernHelper 检测通过，启动插件。");
      startAnima();
    } else {
      if (retryCount >= MAX_RETRIES) {
        toastr.error("Anima 启动失败：等待 酒馆助手 超时。", "依赖缺失");
        return;
      }
      setTimeout(() => waitForTavernHelper(retryCount + 1), 500);
    }
  }

  // 入口点
  $(document).ready(function () {
    waitForTavernHelper();
  });
})();
