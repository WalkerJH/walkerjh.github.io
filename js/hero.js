const heroHeading = document.querySelector(".home .hero h1");

if (heroHeading) {
  initHeroHeading(heroHeading);
}

function initHeroHeading(heading) {
  const text = heading.textContent.trim();
  if (!text) return;

  heading.setAttribute("aria-label", text);

  const fragment = document.createDocumentFragment();
  const words = text.split(/\s+/);
  let charIndex = 0;

  words.forEach((word, wordIndex) => {
    const wordSpan = document.createElement("span");
    wordSpan.className = "hero-word";
    wordSpan.setAttribute("aria-hidden", "true");

    for (const char of word) {
      const charSpan = document.createElement("span");
      charSpan.className = "hero-char";
      charSpan.style.setProperty("--char-index", charIndex++);
      charSpan.textContent = char;
      wordSpan.append(charSpan);
    }

    fragment.append(wordSpan);

    if (wordIndex < words.length - 1) {
      fragment.append(document.createTextNode(" "));
    }
  });

  heading.replaceChildren(fragment);
  heading.dataset.heroReady = "";
}
