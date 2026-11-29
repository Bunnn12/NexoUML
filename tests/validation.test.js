const { test } = require("node:test");
const assert = require("node:assert/strict");
const v = require("../src/validation");

const n = (id, type, parent = null) => ({
  id,
  type,
  parent,
  x: 10,
  y: 10,
  w: 100,
  h: 60,
  label: "Integración ñ",
  color: "#ffffff",
});
const base = () => ({
  version: 1,
  nodes: [
    n("c", "component"),
    n("a", "provided", "c"),
    n("b", "required", "d"),
    n("d", "component"),
  ],
  edges: [
    {
      id: "e",
      type: "assembly",
      source: "a",
      target: "b",
      label: "Servicio",
    },
  ],
});

test("valida nombres y correo con acentos en nombres", () => {
  assert.equal(v.string("  María José  ", 100, "Nombre"), "María José");
  assert.equal(v.email("ABC@Ejemplo.mx"), "abc@ejemplo.mx");
  assert.throws(() => v.email("invalid"));
  assert.throws(() => v.string("a".repeat(101), 100, "Nombre"));
});

test("valida contraseña sin recortarla", () => {
  assert.equal(v.password(" mi clave larga 123 "), " mi clave larga 123 ");
  assert.throws(() => v.password("abc"));
  assert.throws(() => v.password("a".repeat(129)));
});

test("valida IDs MySQL", () => {
  assert.equal(v.id("15"), 15);
  for (const x of ["0", "1 OR 1=1", "4294967296", "-2"])
    assert.throws(() => v.id(x));
});

test("acepta diagrama y elimina propiedades no reconocidas", () => {
  const d = base();
  d.nodes[0].extra = "foo";
  const out = v.diagram(d);
  assert.equal(out.nodes[0].label, "Integración ñ");
  assert.equal(out.nodes[0].extra, undefined);
  assert.equal(out.edges.length, 1);
});

test("rechaza IDs duplicados y extremos inexistentes", () => {
  let d = base();
  d.nodes.push(n("a", "note"));
  assert.throws(() => v.diagram(d));
  d = base();
  d.edges[0].target = "z";
  assert.throws(() => v.diagram(d));
});

test("rechaza ensamblaje inválido y padre inválido", () => {
  let d = base();
  d.edges[0].target = "c";
  assert.throws(() => v.diagram(d));
  d = base();
  d.nodes[1].parent = "b";
  assert.throws(() => v.diagram(d));
});

test("rechaza coordenadas inválidas y tamaños excesivos", () => {
  let d = base();
  d.nodes[0].x = Infinity;
  assert.throws(() => v.diagram(d));
  d = base();
  d.nodes[0].w = 1601;
  assert.throws(() => v.diagram(d));
});

const U = require("../public/js/uml-rules");
const edge = (type, source, target, id = "new") => ({
  id,
  type,
  source,
  target,
  label: "",
});

test("dependencia y asociación pueden coexistir; no duplicados exactos", () => {
  const d = base();
  d.edges = [
    edge("dependency", "c", "d", "dep"),
    edge("association", "c", "d", "as"),
  ];
  assert.equal(v.diagram(d).edges.length, 2);
  d.edges.push(edge("dependency", "c", "d"));
  assert.throws(() => v.diagram(d), /ya existe/);
});

test("rechaza dependencias a notas y asociaciones a puertos", () => {
  const d = base();
  d.nodes.push(n("note", "note"), n("p", "port", "c"));
  d.edges = [edge("dependency", "c", "note")];
  assert.throws(() => v.diagram(d));
  d.edges = [edge("association", "c", "p")];
  assert.throws(() => v.diagram(d));
});

test("acepta nota anotada y realización entre componentes", () => {
  const d = base();
  d.nodes.push(n("note", "note"));
  d.edges.push(
    edge("annotation", "note", "c", "ann"),
    edge("realization", "c", "d", "real"),
  );
  assert.equal(v.diagram(d).edges.length, 3);
});

test("rechaza puerto sin componente y delegación sin partes internas", () => {
  const d = base();
  d.nodes.push(n("p", "port"));
  assert.throws(() => v.diagram(d), /puerto/);
  d.nodes.pop();
  d.edges.push(edge("delegation", "c", "d"));
  assert.throws(() => v.diagram(d));
});

test("interfaz suelta se guarda como borrador pero no se exporta", () => {
  const d = base();
  d.edges = [];
  d.nodes[1].parent = null;
  assert.equal(v.diagram(d).nodes[1].parent, null);
  assert.match(U.diagramIssue(d, { complete: true }), /sin componente/);
});

test("ensamblaje: requiere propietarios distintos y nombres compatibles", () => {
  let d = base();
  d.nodes[2].parent = "c";
  assert.throws(() => v.diagram(d), /distintos/);
  d = base();
  d.nodes[2].label = "Otro";
  assert.throws(() => v.diagram(d), /nombres/);
  d.nodes[1].label = "";
  assert.equal(v.diagram(d).edges.length, 1);
  d.nodes[1].parent = null;
  assert.throws(() => v.diagram(d), /Asocia/);
});

test("ensamblaje y asociación no duplican conexión inversa", () => {
  let d = base();
  d.edges.push(edge("assembly", "b", "a"));
  assert.throws(() => v.diagram(d), /ya existe/);
  d = base();
  d.edges = [
    edge("association", "c", "d", "as"),
    edge("association", "d", "c"),
  ];
  assert.throws(() => v.diagram(d), /ya existe/);
});

test("valida ubicación del puerto en el borde", () => {
  const d = base();
  d.nodes.push({ ...n("p", "port", "c"), x: 3, y: 30, w: 14, h: 14 });
  assert.equal(v.diagram(d).nodes.length, 5);
  d.nodes[4].x = 50;
  assert.throws(() => v.diagram(d), /borde/);
});

test("nombres y apellidos: Unicode, espacios, apóstrofos, guiones, iniciales", () => {
  for (const x of [
    "María José",
    "De la Cruz",
    "O’Connor",
    "Anne-Marie",
    "李",
    "J. R.",
    "Iñaki",
    "Nguyễn",
  ])
    assert.equal(v.personName(x), x);
  assert.equal(v.personName("  Mari\u0301a   José  "), "María José");
});

test("rechaza nombres vacíos, números, símbolos, controles y longitud excesiva", () => {
  for (const x of [
    null,
    "",
    "   ",
    "Astr1d",
    "123",
    "<script>",
    "Ana_",
    "Ana\nMaria",
    "A".repeat(101),
    "---",
    "A 3",
    "A😀",
  ])
    assert.throws(() => v.personName(x), { status: 400 });
});

test("correo: valida formato, dominio, puntos y longitudes", () => {
  assert.equal(v.email("  A.B+test@Ejemplo.mx  "), "a.b+test@ejemplo.mx");
  for (const x of [
    "",
    "a@",
    "a@b",
    "a..b@example.com",
    "a@-example.com",
    "a@example..com",
    "a@b.c@d.com",
    "a b@c.com",
    "a".repeat(65) + "@example.com",
  ])
    assert.throws(() => v.email(x), { status: 400 });
});

test("nueva contraseña: 15 a 128 caracteres, sin reglas de composición", () => {
  assert.equal(v.password("una frase larga"), "una frase larga");
  assert.equal(v.password("ñ".repeat(128)), "ñ".repeat(128));
  for (const x of [
    "",
    " ".repeat(20),
    "a".repeat(14),
    "a".repeat(129),
    "abcdefghijklmnop\n",
  ])
    assert.throws(() => v.password(x), { status: 400 });
});
