'use strict';

window.App = (() => {

    let csrf = '';

    async function api(url, opts = {}) {

        const method = opts.method || 'GET';
        const headers = { Accept: 'application/json' };

        if (!['GET', 'HEAD'].includes(method)) {
            headers['X-CSRF-Token'] = csrf;
            headers['Content-Type'] = 'application/json';
        }

        const res = await fetch(url, {
            method,
            headers,
            credentials: 'same-origin',
            body: opts.body === undefined
                ? undefined
                : JSON.stringify(opts.body)
        });

        let data;

        try {
            data = await res.json();
        } catch {
            throw new Error(
                'El servidor no respondió correctamente.'
            );
        }

        if (!res.ok) {

            const e = new Error(
                data.error || 'No se pudo completar la operación.'
            );

            e.status = res.status;

            throw e;
        }

        if (data.csrf) csrf = data.csrf;

        return data;
    }

    async function session(required = false) {

        const result = await api('/api/session');

        if (required && !result.user) {

            location.replace('/');

            return null;
        }

        return result.user;
    }

    const $ = id => document.getElementById(id);

    function message(el, text = '', success = false) {

        el.textContent = text;

        el.classList.toggle('success', success);
    }

    function busy(button, work) {

        button.disabled = true;

        return Promise.resolve()
            .then(work)
            .finally(() => button.disabled = false);
    }

    return {
        api,
        session,
        $,
        message,
        busy
    };

})();

// Modo nocturno y modo claro.

(() => {

    const root = document.documentElement;
    const key = 'nexouml-theme';

    const link = document.createElement('link');

    link.rel = 'stylesheet';
    link.href = '/css/theme.css';

    document.head.append(link);

    const button = document.createElement('button');

    button.type = 'button';
    button.className = 'secondary theme-toggle';
    button.id = 'theme-toggle';

    function apply(theme) {

        const dark = theme === 'dark';

        root.dataset.theme = dark ? 'dark' : 'light';

        button.textContent = dark ? '☀' : '☾';

        button.title = dark
            ? 'Activar modo claro'
            : 'Activar modo nocturno';

        button.setAttribute('aria-label', 'Modo nocturno');

        button.setAttribute(
            'aria-pressed',
            String(dark)
        );
    }

    let theme = 'light';

    try {
        theme = localStorage.getItem(key) || 'light';
    } catch {}

    apply(theme);

    const host =
        document.querySelector('.top-actions') ||
        document.querySelector('.auth-form-area');

    if (!host) return;

    host.prepend(button);

    button.addEventListener('click', () => {

        const next = root.dataset.theme === 'dark'
            ? 'light'
            : 'dark';

        apply(next);

        try {
            localStorage.setItem(key, next);
        } catch {}

    });

})();