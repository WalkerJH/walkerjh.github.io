const copyButton = document.querySelector(".copy button");

if (copyButton) {
  const copy = copyButton.closest(".copy");
  const message = copy.querySelector(".copy-message");
  const email = copy.parentElement.querySelector('a[href^="mailto:"]').textContent.trim();
  let timeoutId;

  copyButton.addEventListener("click", () => {
    navigator.clipboard.writeText(email);

    message.textContent = "✓ Copied";
    copy.classList.add("is-copied");

    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => {
      copy.classList.remove("is-copied");
      message.textContent = "";
    }, 1500);
  });
}
