import gsap from "gsap";

export function bindWorkRegistration(footer, getState) {
  const link = document.createElement("a");
  link.className = "work-registration";
  link.href = "https://beian.miit.gov.cn/";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "晋ICP备2026020098号";
  link.inert = true;
  link.setAttribute("aria-hidden", "true");
  footer.append(link);
  let previous = -1;

  gsap.ticker.add(() => {
    const { visible, motion, stage } = getState();
    let opacity = 0;
    if (visible && stage && !motion?.filtering) {
      const animated = stage.classList.contains("sheet-ready");
      const limit = animated ? motion.maxTravel : stage.scrollHeight - stage.clientHeight;
      const position = animated ? motion.current : stage.scrollTop;
      const fadeDistance = Math.min(140, Math.max(1, limit * 0.25));
      const progress = limit <= 1 ? 1 : Math.max(0, Math.min(1, 1 - (limit - position) / fadeDistance));
      opacity = Math.round(progress * progress * (3 - 2 * progress) * 1000) / 1000;
    }
    if (opacity === previous) return;
    previous = opacity;
    link.style.opacity = String(opacity);
    link.inert = opacity < 0.05;
    link.setAttribute("aria-hidden", String(opacity < 0.05));
  });
}
