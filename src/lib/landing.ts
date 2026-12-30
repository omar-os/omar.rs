const zh = document.documentElement.lang === "zh";
const menuButton = document.querySelector<HTMLButtonElement>(".menu-button")!;
const menu = document.getElementById("mobile-menu")!;

function setMenu(open: boolean) {
  menu.hidden = !open;
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.setAttribute(
    "aria-label",
    open ? (zh ? "关闭菜单" : "Close menu") : zh ? "打开菜单" : "Open menu",
  );
}
menuButton.addEventListener("click", () => setMenu(menu.hidden));
menu.addEventListener("click", (event) => {
  if (event.target instanceof Element && event.target.closest("a"))
    setMenu(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !menu.hidden) {
    setMenu(false);
    menuButton.focus();
  }
});
matchMedia("(max-width: 767px)").addEventListener("change", () =>
  setMenu(false),
);

function setupTabs(
  selector: string,
  onSelect: (active: HTMLButtonElement) => void,
) {
  const tabs = [...document.querySelectorAll<HTMLButtonElement>(selector)];
  function select(active: HTMLButtonElement) {
    for (const tab of tabs) {
      tab.tabIndex = tab === active ? 0 : -1;
      tab.setAttribute("aria-selected", String(tab === active));
    }
    onSelect(active);
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", (event) => {
      const keys: Record<string, number> = {
        ArrowRight: (index + 1) % tabs.length,
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      };
      if (!Object.hasOwn(keys, event.key)) return;
      event.preventDefault();
      const next = tabs[keys[event.key]];
      select(next);
      next.focus();
    });
  });
}

setupTabs(".setup-tabs button", (active) => {
  const selected = active.getAttribute("aria-controls");
  for (const panel of document.querySelectorAll<HTMLElement>(
    ".setup > [role=tabpanel]",
  )) {
    panel.hidden = panel.id !== selected;
  }
});
setupTabs(".install-tabs button", (active) => {
  const panel = document.getElementById("install-panel")!;
  panel.setAttribute("aria-labelledby", active.id);
  panel.querySelector("code")!.textContent = active.dataset.command!;
  panel.querySelector("p")!.textContent = active.dataset.note!;
  panel.querySelector("button")!.textContent = zh ? "复制" : "Copy";
});

document
  .querySelectorAll<HTMLButtonElement>(".snippet button, [data-copy]")
  .forEach((button) => {
    const content = button.dataset.copy
      ? document.getElementById(button.dataset.copy)!
      : button.parentElement!.querySelector("p,code")!;
    const label = button.querySelector("span") ?? button;
    const copyLabel = label.textContent;
    let reset: number;
    button.addEventListener("click", async () => {
      const text = content.textContent!;
      try {
        await navigator.clipboard.writeText(text);
        if (text !== content.textContent) return;
        label.textContent = zh ? "已复制" : "Copied";
      } catch {
        const preview = content.closest("details");
        if (preview) preview.open = true;
        const range = document.createRange();
        range.selectNodeContents(content);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        label.textContent = zh ? "手动复制" : "Select & copy";
      }
      window.clearTimeout(reset);
      reset = window.setTimeout(() => (label.textContent = copyLabel), 2000);
    });
  });
export {};
