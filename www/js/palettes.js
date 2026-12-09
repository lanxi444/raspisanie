/* ============================================================
   Material 3 dark palettes + custom accent calculation
   ============================================================ */
(function () {
  'use strict';

  function make(label, c) {
    return {
      label: label,
      vars: {
        '--bg': c.bg,
        '--bg-soft': c.bg,
        '--surface': c.sf,
        '--surface-2': c.sf2,
        '--surface-3': c.sf3,
        '--line': c.out,
        '--line-soft': c.outSoft,
        '--text': c.text,
        '--muted': c.muted,
        '--dim': c.dim,
        '--accent': c.p,
        '--on-accent': c.onP,
        '--primary-container': c.pC,
        '--on-primary-container': c.onPC,
        '--secondary': c.s,
        '--on-secondary': c.onS,
        '--secondary-container': c.sC,
        '--on-secondary-container': c.onSC
      }
    };
  }

  var THEMES = {
    purple: make('Purple', {
      p: '#D0BCFF', onP: '#381E72', pC: '#4F378B', onPC: '#EADDFF',
      s: '#CCC2DC', onS: '#332D41', sC: '#4A4458', onSC: '#E8DEF8',
      bg: '#141218', sf: '#1D1B20', sf2: '#25232A', sf3: '#2E2A33',
      out: '#4A454F', outSoft: '#332F38',
      text: '#E6E0E9', muted: '#A8A2AC', dim: '#77717B'
    }),
    blue: make('Blue', {
      p: '#A9C7FF', onP: '#002E69', pC: '#00458F', onPC: '#D6E3FF',
      s: '#BBC7DB', onS: '#253141', sC: '#3B4859', onSC: '#D7E3F8',
      bg: '#0F141A', sf: '#171C22', sf2: '#1F252C', sf3: '#272E36',
      out: '#3E4958', outSoft: '#2B333E',
      text: '#DEE3EA', muted: '#A2ABB8', dim: '#727B87'
    }),
    green: make('Green', {
      p: '#A6D388', onP: '#113800', pC: '#2D4F1E', onPC: '#C1F0A2',
      s: '#BFCBB4', onS: '#2A3424', sC: '#404A38', onSC: '#DBE7CF',
      bg: '#10140E', sf: '#181D15', sf2: '#20261D', sf3: '#282F25',
      out: '#44483D', outSoft: '#2F342B',
      text: '#E1E4DB', muted: '#A9AEA2', dim: '#777C71'
    }),
    coral: make('Coral', {
      p: '#FFB4A9', onP: '#690005', pC: '#93000A', onPC: '#FFDAD6',
      s: '#E7BDB6', onS: '#442925', sC: '#5D3F3A', onSC: '#FFDAD6',
      bg: '#1A1110', sf: '#221716', sf2: '#2B1F1E', sf3: '#342725',
      out: '#53433F', outSoft: '#3A2D2B',
      text: '#F1DEDB', muted: '#B8A5A1', dim: '#83716E'
    }),
    amber: make('Amber', {
      p: '#E8C46A', onP: '#3B2F00', pC: '#574400', onPC: '#FFE08B',
      s: '#D8C88F', onS: '#3A2F05', sC: '#52461F', onSC: '#F5E3A8',
      bg: '#16130A', sf: '#1E1A11', sf2: '#262218', sf3: '#302A1E',
      out: '#4D4739', outSoft: '#373226',
      text: '#EDE3D2', muted: '#B3A991', dim: '#7D7564'
    }),
    teal: make('Teal', {
      p: '#7FD6CF', onP: '#003733', pC: '#00504B', onPC: '#9CF3EB',
      s: '#B2CCC9', onS: '#1D3532', sC: '#334B48', onSC: '#CDE8E4',
      bg: '#0E1414', sf: '#161C1C', sf2: '#1E2524', sf3: '#272E2D',
      out: '#3F4948', outSoft: '#293231',
      text: '#DDE4E3', muted: '#A3AEAC', dim: '#717C7A'
    }),
    mono: make('Mono', {
      p: '#F5F5F5', onP: '#0B0B0B', pC: '#2C2C2C', onPC: '#EDEDED',
      s: '#C8C8C8', onS: '#1B1B1B', sC: '#363636', onSC: '#E8E8E8',
      bg: '#0C0C0C', sf: '#171717', sf2: '#1E1E1E', sf3: '#272727',
      out: '#373737', outSoft: '#262626',
      text: '#F3F3F3', muted: '#9B9B9B', dim: '#6F6F6F'
    })
  };

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function hexToHsl(hex) {
    var value = hex.replace('#', '');
    if (value.length === 3) value = value.split('').map(function (c) { return c + c; }).join('');
    var r = parseInt(value.slice(0, 2), 16) / 255;
    var g = parseInt(value.slice(2, 4), 16) / 255;
    var b = parseInt(value.slice(4, 6), 16) / 255;
    var max = Math.max(r, g, b);
    var min = Math.min(r, g, b);
    var h = 0;
    var s = 0;
    var l = (max + min) / 2;

    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [h, s * 100, l * 100];
  }

  function hslToHex(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = clamp(s, 0, 100) / 100;
    l = clamp(l, 0, 100) / 100;
    var c = (1 - Math.abs(2 * l - 1)) * s;
    var x = c * (1 - Math.abs((h / 60) % 2 - 1));
    var m = l - c / 2;
    var r = 0;
    var g = 0;
    var b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    function part(n) {
      var v = Math.round((n + m) * 255).toString(16);
      return v.length === 1 ? '0' + v : v;
    }
    return '#' + part(r) + part(g) + part(b);
  }

  function custom(hex) {
    var value = /^#[0-9a-fA-F]{6}$/.test(String(hex || '')) ? String(hex) : '#8AB4F8';
    var hsl = hexToHsl(value);
    var h = hsl[0];
    var s = hsl[1];
    var l = hsl[2];

    var primary = hslToHex(h, clamp(s, 48, 92), clamp(l, 70, 82));
    var onPrimary = hslToHex(h, clamp(s * 0.8, 40, 80), 16);
    var primaryContainer = hslToHex(h, clamp(s * 0.55, 28, 55), 30);
    var onPrimaryContainer = hslToHex(h, clamp(s * 0.7, 40, 80), 90);
    var secondary = hslToHex(h, clamp(s * 0.32, 12, 30), 78);
    var onSecondary = hslToHex(h, clamp(s * 0.25, 8, 24), 20);
    var secondaryContainer = hslToHex(h, clamp(s * 0.22, 10, 24), 33);
    var onSecondaryContainer = hslToHex(h, clamp(s * 0.3, 12, 30), 90);
    var bg = hslToHex(h, clamp(s * 0.16, 4, 14), 7);
    var surface = hslToHex(h, clamp(s * 0.18, 5, 15), 10);
    var surface2 = hslToHex(h, clamp(s * 0.18, 5, 15), 13);
    var surface3 = hslToHex(h, clamp(s * 0.16, 4, 14), 17);
    var outline = hslToHex(h, clamp(s * 0.12, 4, 12), 34);
    var outlineSoft = hslToHex(h, clamp(s * 0.12, 4, 12), 22);
    var text = hslToHex(h, clamp(s * 0.12, 3, 12), 93);
    var muted = hslToHex(h, clamp(s * 0.10, 3, 10), 68);
    var dim = hslToHex(h, clamp(s * 0.10, 3, 10), 48);

    return make('Custom', {
      p: primary, onP: onPrimary, pC: primaryContainer, onPC: onPrimaryContainer,
      s: secondary, onS: onSecondary, sC: secondaryContainer, onSC: onSecondaryContainer,
      bg: bg, sf: surface, sf2: surface2, sf3: surface3,
      out: outline, outSoft: outlineSoft,
      text: text, muted: muted, dim: dim
    });
  }

  function resolve(palette) {
    if (palette && palette.id === 'custom') return custom(palette.custom);
    return THEMES[palette && palette.id] || THEMES.mono;
  }

  function apply(palette) {
    var definition = resolve(palette);
    var root = document.documentElement;
    Object.keys(definition.vars).forEach(function (key) {
      root.style.setProperty(key, definition.vars[key]);
    });
    root.dataset.theme = palette && palette.id ? palette.id : 'mono';
    root.style.colorScheme = 'dark';
    return definition;
  }

  window.M3 = {
    themes: THEMES,
    custom: custom,
    resolve: resolve,
    apply: apply,
    defaultCustom: '#8AB4F8'
  };
})();
