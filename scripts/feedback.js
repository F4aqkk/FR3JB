(() => {
  const dialog = document.getElementById("feedback");
  const form = document.getElementById("feedback-form");
  const note = document.getElementById("feedback-copy");
  const error = document.getElementById("feedback-error");
  const success = document.getElementById("feedback-success");
  const result = document.getElementById("feedback-result");
  const submit = form.querySelector('button[type="submit"]');
  const fields = [...form.querySelectorAll("input, textarea")];
  const preview = new URLSearchParams(location.search).get("preview") === "1";
  const initialButton = submit.innerHTML;
  const introduction = note.textContent;
  let pending = false;

  function endpoint() {
    const action = form.getAttribute("action") || "";
    return /^https:\/\/formsubmit\.co\/ajax\/[a-z0-9]+\/?$/i.test(action) ? action : "";
  }

  function setFieldError(field, message) {
    if (message) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
    document.getElementById(field.name + "-error").textContent = message;
  }

  function setError(message = "") {
    error.textContent = message;
    error.hidden = !message;
  }

  function finish(message) {
    form.reset();
    form.hidden = true;
    result.textContent = message;
    success.hidden = false;
    if (dialog.open) success.querySelector("button").focus();
  }

  for (const trigger of document.querySelectorAll("[data-feedback]")) {
    trigger.addEventListener("click", () => {
      if (form.hidden) {
        form.hidden = false;
        success.hidden = true;
      }
      note.textContent = introduction;
      if (preview) note.textContent += " В прототипе отправка имитируется.";
      else if (!endpoint()) note.textContent = "Отправка отзывов временно недоступна.";
      form.hidden = !preview && !endpoint();
      dialog.showModal();
    });
  }

  form.addEventListener("input", ({ target: field }) => {
    if (fields.includes(field) && field.value.trim() && field.validity.valid)
      setFieldError(field, "");
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (pending || form.hidden) return;
    setError();
    let firstInvalid;
    for (const field of fields) {
      const missing = !field.value.trim();
      const message = missing
        ? "Заполни это поле."
        : field.validity.typeMismatch
          ? "Проверь адрес email."
          : "";
      setFieldError(field, message);
      if (message) firstInvalid ||= field;
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    if (preview) {
      finish("Демо-отправка выполнена. Спасибо за отзыв!");
      return;
    }
    const url = endpoint();
    if (!url) {
      setError("Отправка пока недоступна. Адрес формы обратной связи ещё не подключён.");
      return;
    }

    const data = new URLSearchParams();
    for (const field of fields) data.set(field.name, field.value.trim());
    if (location.protocol === "https:" || location.protocol === "http:") {
      data.set("_url", location.origin + location.pathname);
    }
    pending = true;
    submit.disabled = true;
    submit.textContent = "Отправка…";
    try {
      const response = await fetch(url, {
        method: form.method,
        body: data,
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(60000),
      });
      const payload = response.ok ? await response.json().catch(() => null) : null;
      if (payload?.success === true || payload?.success === "true") {
        finish("Спасибо! Сообщение отправлено.");
      } else if (response.status === 429) {
        setError("Слишком много попыток. Подожди немного и отправь сообщение ещё раз.");
      } else {
        setError("Сервис не принял сообщение. Попробуй отправить его ещё раз.");
      }
    } catch (error) {
      const message = error.name === "TimeoutError"
        ? "Сервис не подтвердил отправку. Подожди немного перед повторной попыткой."
        : "Не удалось связаться с сервисом. Проверь интернет и попробуй снова.";
      setError(message);
    } finally {
      pending = false;
      submit.disabled = false;
      submit.innerHTML = initialButton;
    }
  });
})();
