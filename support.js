/* Dark Silk: roda os artboards (.dc.html) do canvas como pagina normal, fora do Claude.
   Entra no lugar do support.js do canvas. Entende o que os artboards usam:
   {{ buracos }}, <sc-for>, <sc-if>, onClick e estado (setState). */
(function () {
  'use strict';

  var base = document.createElement('style');
  base.textContent = 'x-dc{display:block}x-dc:not([data-pronto]){visibility:hidden}';
  document.head.appendChild(base);
  var vp = document.createElement('meta');
  vp.name = 'viewport';
  vp.content = 'width=device-width, initial-scale=1';
  document.head.appendChild(vp);
  var robos = document.createElement('meta');
  robos.name = 'robots';
  robos.content = 'noindex, nofollow';
  document.head.appendChild(robos);

  class DCLogic {
    constructor(props) { this.props = props || {}; }
    setState(patch) {
      var p = typeof patch === 'function' ? patch(this.state || {}) : patch;
      this.state = Object.assign({}, this.state || {}, p);
      if (this.__render) this.__render();
    }
    forceUpdate() { if (this.__render) this.__render(); }
  }

  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var WHOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;

  function lookup(scope, path) {
    path = String(path).trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    var parts = path.split('.');
    var v = scope;
    for (var i = 0; i < parts.length; i++) {
      if (v == null) return undefined;
      v = v[parts[i]];
    }
    return v;
  }
  function texto(v) { return v == null || v === false ? '' : String(v); }
  function preencher(str, scope) {
    return str.replace(HOLE, function (_, p) { return texto(lookup(scope, p)); });
  }
  /* no canvas as fotos sao /_blob/<id>; aqui ficam em img/<id>.jpg */
  function foto(v) {
    return typeof v === 'string' && v.indexOf('/_blob/') === 0 ? 'img/' + v.slice(7) + '.jpg' : v;
  }
  function caminho(attr) { return (attr || '').replace(/[{}]/g, ''); }

  function render(node, scope, out) {
    if (node.nodeType === 3) {
      out.push(document.createTextNode(preencher(node.nodeValue, scope)));
      return;
    }
    if (node.nodeType !== 1) return;
    var tag = node.localName;
    var kids = node.childNodes;
    var i;
    if (tag === 'helmet') return;
    if (tag === 'sc-for') {
      var lista = lookup(scope, caminho(node.getAttribute('list'))) || [];
      var como = node.getAttribute('as') || 'item';
      lista.forEach(function (item, idx) {
        var s = Object.create(scope);
        s[como] = item;
        s.$index = idx;
        for (var k = 0; k < kids.length; k++) render(kids[k], s, out);
      });
      return;
    }
    if (tag === 'sc-if') {
      if (lookup(scope, caminho(node.getAttribute('value')))) {
        for (i = 0; i < kids.length; i++) render(kids[i], scope, out);
      }
      return;
    }
    var el = document.createElementNS(node.namespaceURI, node.localName);
    Array.prototype.slice.call(node.attributes).forEach(function (a) {
      var nome = a.name;
      if (nome.indexOf('hint-') === 0) return;
      var m = WHOLE.exec(a.value);
      if (m) {
        var v = lookup(scope, m[1]);
        if (nome.indexOf('on') === 0) {
          if (typeof v === 'function') el.addEventListener(nome.slice(2).toLowerCase(), v);
          return;
        }
        if (typeof v === 'boolean' && nome.indexOf('aria-') !== 0) {
          if (v) el.setAttribute(nome, '');
          return;
        }
        if (v == null) return;
        el.setAttribute(nome, foto(String(v)));
        return;
      }
      if (a.value.indexOf('{{') !== -1) {
        el.setAttribute(nome, preencher(a.value, scope));
        return;
      }
      el.setAttribute(nome, nome === 'src' ? foto(a.value) : a.value);
    });
    var dentro = [];
    for (i = 0; i < kids.length; i++) render(kids[i], scope, dentro);
    dentro.forEach(function (c) { el.appendChild(c); });
    out.push(el);
  }

  function montar() {
    var root = document.querySelector('x-dc');
    var script = document.querySelector('script[data-dc-script]');
    if (!root || !script) return;
    var helmet = root.querySelector('helmet');
    if (helmet) {
      while (helmet.firstChild) document.head.appendChild(helmet.firstChild);
      helmet.remove();
    }
    var molde = document.createDocumentFragment();
    while (root.firstChild) molde.appendChild(root.firstChild);

    var props = {};
    try {
      var decl = JSON.parse(script.getAttribute('data-props') || '{}');
      Object.keys(decl).forEach(function (k) {
        if (decl[k] && typeof decl[k] === 'object' && 'default' in decl[k]) props[k] = decl[k].default;
      });
    } catch (e) { /* sem props */ }

    var Component = new Function('DCLogic', script.textContent + '\nreturn Component;')(DCLogic);
    var comp = new Component(props);
    comp.__render = function () {
      var guardados = {};
      root.querySelectorAll('input[id], select[id]').forEach(function (f) { guardados[f.id] = f.value; });
      var vals = comp.renderVals() || {};
      var out = [];
      molde.childNodes.forEach(function (n) { render(n, vals, out); });
      root.replaceChildren.apply(root, out);
      Object.keys(guardados).forEach(function (id) {
        var f = document.getElementById(id);
        if (f) f.value = guardados[id];
      });
      root.setAttribute('data-pronto', '');
    };
    var aviso = document.createElement('div');
    aviso.textContent = 'Prévia do site · valores fictícios';
    aviso.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:30;padding:6px 12px;background:rgba(20,18,18,.92);color:#e8e1d3;border:1px solid #6b655e;font:400 11px/1.4 Jost,Arial,sans-serif;letter-spacing:.08em;pointer-events:none';
    document.body.appendChild(aviso);
    comp.__render();
    if (typeof comp.componentDidMount === 'function') comp.componentDidMount();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
  else montar();
})();
