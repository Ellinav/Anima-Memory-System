const PANEL = ".mes_text [data-anima-status-panel]";
const ROW = ".mes[mesid]";
const MARKER = /\{\{ANIMA_STATUS::\d+\}\}/;

export function getTavernHelperRenderDepth(settings) {
  // The current key wins even when the helper retained old settings after migration.
  const depth = settings?.tavern_helper !== undefined
    ? settings.tavern_helper?.render?.depth
    : settings?.TavernHelper?.render?.render_depth;
  return Number.isSafeInteger(depth) && depth >= 0 ? depth : 0;
}

export function getStatusRenderStart(length, depth) {
  return depth === 0 ? 0 : Math.max(0, length - depth);
}

export function createStatusRenderWindow({ chatElement, getContext, getDepth, refreshMessages }) {
  let previous;

  function removePanelsBefore(start) {
    for (const panel of chatElement.querySelectorAll(PANEL)) {
      const row = panel.closest(ROW);
      if (row?.parentElement === chatElement && Number(row.getAttribute("mesid")) < start) {
        panel.remove();
      }
    }
  }

  function restorePanels({ chat }, start, end) {
    const ids = [];
    for (const row of chatElement.querySelectorAll(`:scope > ${ROW}`)) {
      const id = Number(row.getAttribute("mesid"));
      if (id < start || id >= end || row.querySelector(PANEL)) continue;
      const message = chat?.[id];
      const text = message?.extra?.display_text ?? message?.mes;
      if (MARKER.test(text ?? "")) ids.push(id);
    }
    if (ids.length) return refreshMessages(ids);
  }

  function reconcile() {
    const context = getContext();
    const length = context.chat?.length ?? 0;
    const start = getStatusRenderStart(length, getDepth());
    const { chat, chatId, characterId, groupId } = context;
    const last = previous;
    previous = { chat, chatId, characterId, groupId, start };
    if (!last || last.chat !== chat || last.chatId !== chatId ||
        last.characterId !== characterId || last.groupId !== groupId) {
      // Newly printed messages already go through the macro's depth check.
      if (start) removePanelsBefore(start);
    } else if (start > last.start) {
      removePanelsBefore(start);
    } else if (start < last.start) {
      return restorePanels(context, start, Math.min(last.start, length));
    }
  }

  function refreshEnabled(enabled) {
    const context = getContext();
    const length = context.chat?.length ?? 0;
    if (!enabled) {
      removePanelsBefore(Infinity);
      return;
    }
    return restorePanels(context, getStatusRenderStart(length, getDepth()), length);
  }

  return { reconcile, refreshEnabled };
}
