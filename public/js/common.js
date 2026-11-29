"use strict";
window.App = (() => {
  let csrf = "";
  async function api(url, opts = {}) {
    const method = opts.method || "GET";
    const headers = { Accept: "application/json" };
    if (!["GET", "HEAD"].includes(method)) {
      headers["X-CSRF-Token"] = csrf;
      headers["Content-Type"] = "application/json";
    }
    const res = await fetch(url, {
      method,
      headers,
      credentials: "same-origin",
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
    let data;
    try {
      data = await res.json();
    } catch {
      throw new Error("El servidor no respondió correctamente.");
    }
    if (!res.ok) {
      const e = new Error(data.error || "No se pudo completar la operación.");
      e.status = res.status;
      throw e;
    }
    if (data.csrf) csrf = data.csrf;
    return data;
  }
  async function session(required = false) {
    const result = await api("/api/session");
    if (required && !result.user) {
      location.replace("/");
      return null;
    }
    return result.user;
  }
  const $ = (id) => document.getElementById(id);
  function message(el, text = "", success = false) {
    el.textContent = text;
    el.classList.toggle("success", success);
  }
  function busy(button, work) {
    button.disabled = true;
    return Promise.resolve()
      .then(work)
      .finally(() => (button.disabled = false));
  }
  return { api, session, $, message, busy };
})();
