(function (root, factory) {
    'use strict';

    const rules = factory();

    if (typeof module === 'object' && module.exports)
        module.exports = rules;
    else
        root.AccountRules = rules;

})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
    'use strict';

    const fail = message => {
        const e = new Error(message);
        e.status = 400;
        throw e;
    };

    function personName(value, label = 'Nombre') {
        if (typeof value !== 'string' || /[\p{Cc}\p{Cf}]/u.test(value))
            fail(`${label}: escribe un valor válido.`);

        const s = value.normalize('NFC').trim().replace(/\p{Zs}+/gu, ' ');

        if (!s || [...s].length > 100)
            fail(`${label}: campo obligatorio de hasta 100 caracteres.`);

        if (!/^(?:\p{L}\p{M}*)+(?:(?:[ '\u2019\u02bc\-\u2010\u2011·]|\. ?)(?:\p{L}\p{M}*)+)*\.?$/u.test(s))
            fail(`${label}: usa letras, espacios, guiones, apóstrofos o puntos; no números ni otros símbolos.`);

        return s;
    }

    function email(value) {
        if (typeof value !== 'string')
            fail('El correo es obligatorio.');

        const s = value.trim().toLowerCase();

        if (!s || s.length > 254 || /[\p{Cc}\p{Cf}\s]/u.test(s))
            fail('Escribe un correo electrónico válido.');

        const parts = s.split('@');

        if (parts.length !== 2)
            fail('Escribe un correo electrónico válido.');

        const [local, domain] = parts;

        if (
            local.length > 64 ||
            !/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i.test(local) ||
            !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(domain)
        )
            fail('Escribe un correo electrónico válido.');

        return s;
    }

    function password(value) {
        if (
            typeof value !== 'string' ||
            [...value].length < 6 ||
            /[\p{Cc}]/u.test(value) ||
            !/\p{Lu}/u.test(value) ||
            !/\p{Ll}/u.test(value) ||
            !/[\p{P}\p{S}]/u.test(value)
        )
            fail('La contraseña debe tener al menos 6 caracteres, una mayúscula, una minúscula y un carácter especial.');

        if ([...value].length > 128)
            fail('La contraseña es demasiado larga.');

        return value;
    }

    return { personName, email, password };
});