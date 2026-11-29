"use strict";
// Reglas compartidas por el navegador y la API. Subconjunto de UML 2.5.1.
(function (root, factory) {
  const rules = factory();
  if (typeof module === "object" && module.exports) module.exports = rules;
  else root.UMLRules = rules;
})(typeof globalThis === "object" ? globalThis : this, () => {
  const isInterface = (n) => !!n && ["provided", "required"].includes(n.type);
  const types = [
    "dependency",
    "assembly",
    "realization",
    "association",
    "annotation",
  ];
  const attachable = (n) => isInterface(n) || n?.type === "port";
  function parentIssue(n, parent) {
    if (!attachable(n))
      return parent ? "Este elemento no admite un componente asociado." : null;
    if (!parent)
      return n.type === "port"
        ? "Un puerto debe estar situado en el borde de un componente."
        : null;
    if (parent.type !== "component")
      return "El elemento debe estar asociado a un componente.";
    return null;
  }
  function edgeIssue(e, nodes, edges = []) {
    const lookup = new Map(nodes.map((n) => [n.id, n])),
      a = lookup.get(e.source),
      b = lookup.get(e.target);
    if (!a || !b || a.id === b.id)
      return "Selecciona dos elementos diferentes.";
    if (!types.includes(e.type))
      return "La relación no está disponible en este editor (la delegación necesita partes internas).";
    const bothComponents = a.type === "component" && b.type === "component";
    if (
      ["association", "realization", "dependency"].includes(e.type) &&
      !bothComponents
    )
      return "Esta relación se admite entre dos componentes. Para conectar interfaces utiliza Ensamblaje.";
    if (
      e.type === "annotation" &&
      !(
        (a.type === "note" && b.type !== "note") ||
        (b.type === "note" && a.type !== "note")
      )
    )
      return "Una anotación debe conectar una nota con un elemento UML.";
    if (e.type === "assembly") {
      if (!isInterface(a) || !isInterface(b) || a.type === b.type)
        return "El ensamblaje requiere una interfaz provista y una requerida.";
      if (!a.parent || !b.parent)
        return "Asocia ambas interfaces a sus componentes antes de ensamblarlas.";
      if (a.parent === b.parent)
        return "En este editor el ensamblaje conecta interfaces de componentes distintos.";
      if (a.label.trim() && b.label.trim() && a.label.trim() !== b.label.trim())
        return "Los nombres de las interfaces del ensamblaje deben coincidir si ambos están definidos.";
    }
    const undirected = ["assembly", "association", "annotation"].includes(
      e.type,
    );
    const others = edges.filter((x) => x.id !== e.id);
    if (
      others.some(
        (x) =>
          x.type === e.type &&
          ((x.source === e.source && x.target === e.target) ||
            (undirected && x.source === e.target && x.target === e.source)),
      )
    )
      return "Esa relación ya existe entre los mismos elementos.";
    // Una ocurrencia gráfica del símbolo por conexión; el usuario puede añadir otra.
    if (
      e.type === "assembly" &&
      others.some(
        (x) =>
          x.type === "assembly" &&
          [x.source, x.target].some((k) => k === a.id || k === b.id),
      )
    )
      return "Cada símbolo admite un ensamblaje. Añade otra interfaz para una conexión adicional.";
    return null;
  }
  function diagramIssue(data, { complete = false } = {}) {
    const lookup = new Map(data.nodes.map((n) => [n.id, n]));
    for (const n of data.nodes) {
      if (n.parent && !lookup.has(n.parent))
        return "El componente asociado ya no existe.";
      const issue = parentIssue(n, lookup.get(n.parent));
      if (issue) return issue;
      if (n.type === "port" && n.parent) {
        const p = lookup.get(n.parent),
          x = n.x + n.w / 2,
          y = n.y + n.h / 2,
          t = 1;
        const onVertical =
          (Math.abs(x - p.x) <= t || Math.abs(x - p.x - p.w) <= t) &&
          y >= p.y - t &&
          y <= p.y + p.h + t;
        const onHorizontal =
          (Math.abs(y - p.y) <= t || Math.abs(y - p.y - p.h) <= t) &&
          x >= p.x - t &&
          x <= p.x + p.w + t;
        if (!onVertical && !onHorizontal)
          return "El puerto debe estar sobre el borde del componente.";
      }
      if (complete && isInterface(n) && !n.parent)
        return "Hay una interfaz sin componente. Conéctala antes de exportar.";
    }
    for (const e of data.edges) {
      const issue = edgeIssue(e, data.nodes, data.edges);
      if (issue) return issue;
    }
    return null;
  }
  return {
    types,
    isInterface,
    attachable,
    parentIssue,
    edgeIssue,
    diagramIssue,
  };
});
