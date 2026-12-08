const menuButton = document.querySelector<HTMLButtonElement>(".menu-button")!;
const menu = document.getElementById("mobile-menu")!;

function setMenu(open: boolean) {
  menu.hidden = !open;
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.setAttribute("aria-label", open ? "Close menu" : "Open menu");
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

const methods = [
  {
    command: "curl -fsSL https://omar.rs/install.sh | sh",
    note: "Recommended for macOS and Linux. Installs OMAR binaries to /usr/local/bin.",
  },
  {
    command: "brew install omar-os/omar/omar",
    note: "Install through the official OMAR Homebrew tap.",
  },
  {
    command:
      "git clone https://github.com/omar-os/omar.git\ncd omar && make install",
    note: "Requires Rust 1.89+, GNU Make, Node.js 22.13+, and elan.",
  },
];
const tabs = [
  ...document.querySelectorAll<HTMLButtonElement>(".install-tabs [role=tab]"),
];
const panel = document.getElementById("install-panel")!;
const code = panel.querySelector("code")!;
const copy = panel.querySelector("button")!;
const announce = panel.querySelector<HTMLElement>("[aria-live]")!;
let resetCopy: number | undefined;

function copyLabel(label: string) {
  copy.textContent = label;
  announce.textContent = label;
}

function selectMethod(index: number) {
  tabs.forEach((tab, i) => {
    tab.setAttribute("aria-selected", String(i === index));
    tab.tabIndex = i === index ? 0 : -1;
  });
  panel.setAttribute("aria-labelledby", tabs[index].id);
  code.textContent = methods[index].command;
  panel.querySelector("p")!.textContent = methods[index].note;
  window.clearTimeout(resetCopy);
  copyLabel("Copy");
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
    if (!(event.key in keys)) return;
    event.preventDefault();
    selectMethod(keys[event.key]);
    tabs[keys[event.key]].focus();
  });
});

copy.addEventListener("click", async () => {
  const command = code.textContent ?? "";
  try {
    await navigator.clipboard.writeText(command);
    if (code.textContent !== command) return;
    copyLabel("Copied");
  } catch {
    const range = document.createRange();
    range.selectNodeContents(code);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    announce.textContent = "Select and copy the command.";
    return;
  }
  window.clearTimeout(resetCopy);
  resetCopy = window.setTimeout(() => copyLabel("Copy"), 2000);
});
