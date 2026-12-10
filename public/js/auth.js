'use strict';

const { api, session, $, message, busy } = App;
let register = false;

const form = $('auth-form');
$('submit-auth').disabled = true;

function mode() {
    register = !register;

    $('name-fields').classList.toggle('hidden', !register);
    $('password-help').classList.toggle('hidden', !register);

    $('nombre').required = register;
    $('apellido').required = register;
    $('password').minLength = register ? 6 : 0;
    $('password').autocomplete = 'off';

    $('auth-title').textContent = register
        ? 'Crea tu cuenta'
        : 'Inicia sesión';

    $('auth-subtitle').textContent = register
        ? 'Comienza a crear tus diagramas UML.'
        : 'Continúa con tus proyectos y diagramas.';

    $('submit-auth').textContent = register
        ? 'Crear mi cuenta'
        : 'Entrar a mi espacio';

    $('switch-text').textContent = register
        ? '¿Ya tienes cuenta?'
        : '¿Todavía no tienes cuenta?';

    $('switch-mode').textContent = register
        ? 'Inicia sesión'
        : 'Regístrate';

    message($('auth-error'));
}

$('switch-mode').onclick = mode;

session().then(user => {
    if (user)
        location.replace('/perfil.html');
    else
        $('submit-auth').disabled = false;
}).catch(e => {
    message($('auth-error'), e.message + ' Recarga la página.');
});

form.onsubmit = e => {
    e.preventDefault();
    message($('auth-error'));

    busy($('submit-auth'), async () => {
        try {
            const body = {};

            if (register) {
                body.nombre = AccountRules.personName(
                    $('nombre').value, 'Nombre'
                );

                body.apellido = AccountRules.personName(
                    $('apellido').value, 'Apellido'
                );
            }

            body.correo = AccountRules.email($('correo').value);
            body.password = $('password').value;

            if (register)
                AccountRules.password(body.password);
            else if (!body.password.trim())
                throw new Error('Escribe tu contraseña.');

            await api(register ? '/api/register' : '/api/login', {
                method: 'POST',
                body
            });

            location.replace('/perfil.html');

        } catch (e) {
            message($('auth-error'), e.message);
        }
    });
};