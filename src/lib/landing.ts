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

const tabs = [
  ...document.querySelectorAll<HTMLButtonElement>(".install-tabs button"),
];
const panel = document.getElementById("install-panel")!;
const copyLabel = zh ? "复制" : "Copy";
function selectMethod(index: number) {
  const active = tabs[index];
  tabs.forEach((tab, i) => {
    tab.tabIndex = index === i ? 0 : -1;
    tab.setAttribute("aria-selected", String(index === i));
  });
  panel.setAttribute("aria-labelledby", active.id);
  panel.querySelector("code")!.textContent = active.dataset.command!;
  panel.querySelector("p")!.textContent = active.dataset.note!;
  panel.querySelector("button")!.textContent = copyLabel;
}
tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectMethod(index));
  tab.addEventListener("keydown", (event) => {
    const keys: Record<string, number> = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    selectMethod(keys[event.key]);
    tabs[keys[event.key]].focus();
  });
});
document
  .querySelectorAll<HTMLButtonElement>(".snippet button")
  .forEach((button) => {
    const content = button.parentElement!.querySelector("p,code")!;
    let reset: number;
    button.addEventListener("click", async () => {
      const text = content.textContent!;
      try {
        await navigator.clipboard.writeText(text);
        if (text !== content.textContent) return;
        button.textContent = zh ? "已复制" : "Copied";
      } catch {
        const range = document.createRange();
        range.selectNodeContents(content);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        button.textContent = zh ? "手动复制" : "Select & copy";
      }
      window.clearTimeout(reset);
      reset = window.setTimeout(() => (button.textContent = copyLabel), 2000);
    });
  });
export {};
