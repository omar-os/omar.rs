import { coordinationSteps } from "./coordination-steps";

function mountExample(root: HTMLElement) {
  const find = <T extends HTMLElement>(selector: string) =>
    root.querySelector<T>(selector)!;
  const [play, previous, next, reset] =
    root.querySelectorAll<HTMLButtonElement>(".coord-transport button");
  const stepButtons = [
    ...root.querySelectorAll<HTMLButtonElement>(".coord-step-list button"),
  ];
  const cards = [...root.querySelectorAll<HTMLElement>(".coord-node")].map(
    (card) => ({
      card,
      badge: card.querySelector<HTMLElement>(".coord-node-top b")!,
      description: card.querySelector("p")!,
      result: card.querySelector("strong")!,
    }),
  );
  const last = coordinationSteps.length - 1;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const story = find(".coord-story");
  const slides = root.querySelectorAll<HTMLElement>(".coord-slide");
  const details = find<HTMLButtonElement>(".coord-details-toggle");
  let index = 0;
  let playing = false;

  // One clock drives the step rail, the node indicators, and the next step.
  const clock = root.animate(
    [{ "--coord-progress": "0" }, { "--coord-progress": "1" }],
    { duration: 2000, fill: "both", easing: "linear" },
  );
  clock.pause();

  function updateStatus() {
    const activity = coordinationSteps[index].nodes
      .filter((node) => ["active", "attention", "ready"].includes(node.state))
      .map((node) => node.status)
      .join(" & ");
    const status = playing ? activity : "Paused";
    find(".coord-meta span:last-child").textContent =
      `${status} · Step ${index + 1} of ${last + 1}`;
    play.textContent = playing
      ? "Pause"
      : Number(clock.currentTime) > 0
        ? "Resume"
        : "Play Example";
    root.dataset.playing = String(playing);
    story.setAttribute("aria-live", playing ? "off" : "polite");
  }

  function setPlaying(value: boolean) {
    playing = value;
    if (playing) clock.play();
    else clock.pause();
    updateStatus();
  }

  function show(stepIndex: number) {
    index = stepIndex;
    clock.currentTime = 0;
    const step = coordinationSteps[index];
    previous.disabled = index === 0;
    next.disabled = index === last;
    updateStatus();
    find(".coord-story > span").textContent = String(index + 1).padStart(
      2,
      "0",
    );
    slides.forEach((slide, i) => {
      if (i === index) slide.removeAttribute("aria-hidden");
      else slide.setAttribute("aria-hidden", "true");
    });
    find(".coord-branch-arrow span").textContent = step.patch;
    find(".revision-route-line").classList.toggle("active", step.revision);
    cards.forEach(({ card, badge, description, result }, i) => {
      const node = step.nodes[i];
      card.dataset.state = node.state;
      badge.hidden = !node.status;
      badge.textContent = node.status;
      description.textContent = node.description;
      result.textContent = node.result;
    });
    stepButtons.forEach((button, i) => {
      if (index === i) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
      button.dataset.passed = String(i < index);
    });
  }

  clock.onfinish = () => {
    if (playing && clock.playState === "finished") {
      show((index + 1) % coordinationSteps.length);
      clock.play();
    }
  };

  // Start on the first visit, including direct links and late scrolling.
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        if (!motion.matches) setPlaying(true);
      }
    },
    { rootMargin: "0px 0px -64px 0px" },
  );
  observer.observe(root);

  function selectStep(i: number) {
    observer.disconnect();
    setPlaying(false);
    show(i);
  }

  const controls = new AbortController();
  const options = { signal: controls.signal };
  details.hidden = false;
  details.addEventListener(
    "click",
    () => {
      const expanded = details.getAttribute("aria-expanded") !== "true";
      details.setAttribute("aria-expanded", String(expanded));
      details.querySelector("span")!.textContent = expanded
        ? "Hide details"
        : "Show details";
    },
    options,
  );
  play.addEventListener(
    "click",
    () => {
      observer.disconnect();
      setPlaying(!playing);
    },
    options,
  );
  previous.addEventListener("click", () => selectStep(index - 1), options);
  next.addEventListener("click", () => selectStep(index + 1), options);
  reset.addEventListener("click", () => selectStep(0), options);
  stepButtons.forEach((button, i) =>
    button.addEventListener("click", () => selectStep(i), options),
  );
  motion.addEventListener(
    "change",
    () => {
      if (motion.matches) setPlaying(false);
    },
    options,
  );

  return () => {
    observer.disconnect();
    controls.abort();
    clock.onfinish = null;
    clock.cancel();
  };
}

class CoordinationExample extends HTMLElement {
  private cleanup?: () => void;
  connectedCallback() {
    this.cleanup = mountExample(this);
  }
  disconnectedCallback() {
    this.cleanup?.();
  }
}
customElements.define("coordination-example", CoordinationExample);
