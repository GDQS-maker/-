/* 黄河馆脉 · 公共脚本（离线、无构建） */
(function () {
  "use strict";

  /* register synchronously: page scripts run before DOMContentLoaded */
  if (window.echarts && window.CHINA_GEO) echarts.registerMap("china", window.CHINA_GEO);

  var BASIN = ["青海省", "四川省", "甘肃省", "宁夏回族自治区", "内蒙古自治区", "陕西省", "山西省", "河南省", "山东省"];
  var BASIN_SHORT = { "青海省": "青海", "四川省": "四川", "甘肃省": "甘肃", "宁夏回族自治区": "宁夏", "内蒙古自治区": "内蒙古", "陕西省": "陕西", "山西省": "山西", "河南省": "河南", "山东省": "山东" };
  var BASIN_ORDER = ["青海", "四川", "甘肃", "宁夏", "内蒙古", "陕西", "山西", "河南", "山东"];
  var LEVEL_LABEL = { 1: "一级", 2: "二级", 3: "三级", 4: "未定级" };
  var charts = new Set();

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(n, d) {
    if (n === null || n === undefined || isNaN(n)) return "—";
    var digits = d === undefined ? 0 : d;
    return Number(n).toLocaleString("zh-CN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }
  function fmtWan(n) {
    if (n === null || n === undefined || isNaN(n)) return "—";
    if (n >= 10000) return fmt(n / 10000, 2) + " 亿";
    return fmt(n, n < 100 ? 2 : 1);
  }
  function pct(n, d) {
    if (n === null || n === undefined || isNaN(n)) return "—";
    return fmt(n, d === undefined ? 1 : d) + "%";
  }
  function byId(id) {
    return (window.MUSEUMS || []).find(function (m) { return m.id === id; });
  }
  function provinceList() {
    return Array.from(new Set((window.MUSEUMS || []).map(function (m) { return m.province; })))
      .sort(function (a, b) { return BASIN_ORDER.indexOf(a) - BASIN_ORDER.indexOf(b); });
  }
  function typeList() {
    return Array.from(new Set((window.MUSEUMS || []).map(function (m) { return m.type; })));
  }
  function museumUrl(id, back) {
    var u = "museum.html?id=" + encodeURIComponent(id);
    if (back) u += "&back=" + encodeURIComponent(back);
    return u;
  }
  function currentQuery() {
    return location.search.replace(/^\?/, "");
  }

  /* ---------- theme ---------- */
  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem("yr-theme"); } catch (e) {}
    var qp = null;
    try { qp = new URLSearchParams(location.search).get("theme"); } catch (e) {}
    if (qp === "dark" || qp === "light") {
      saved = qp;
      try { localStorage.setItem("yr-theme", qp); } catch (e) {}
    }
    if (saved === "dark" || saved === "light") document.documentElement.setAttribute("data-theme", saved);
    updateThemeButton();
  }
  function updateThemeButton() {
    var btn = document.getElementById("themeToggle");
    if (!btn) return;
    var dark = document.documentElement.getAttribute("data-theme") === "dark";
    btn.textContent = dark ? "☀" : "◐";
    btn.setAttribute("aria-label", dark ? "切换到浅色模式" : "切换到深色模式");
    btn.title = dark ? "浅色模式" : "深色模式";
  }
  function toggleTheme() {
    var dark = document.documentElement.getAttribute("data-theme") === "dark";
    var next = dark ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("yr-theme", next); } catch (e) {}
    updateThemeButton();
    if (typeof window.__render === "function") {
      try { window.__render(); } catch (e) { console.error(e); }
    }
  }

  function theme() {
    var cs = getComputedStyle(document.documentElement);
    var v = function (n) { return cs.getPropertyValue(n).trim(); };
    return {
      text: v("--ink-2"), strong: v("--ink"), muted: v("--muted"),
      grid: v("--grid"), axis: v("--axis"), surface: v("--surface"), surface2: v("--surface-2"), page: v("--page"),
      lv: [null, v("--lv1"), v("--lv2"), v("--lv3"), v("--lv4")],
      cat: [v("--cat1"), v("--cat2"), v("--cat3"), v("--cat4"), v("--cat5"), v("--cat6")],
      series: v("--series"), emphasis: v("--emphasis"), deemph: v("--deemph"),
      accent: v("--accent"), red: v("--red"), good: v("--good"),
      mapBase: v("--map-base"), mapBasin: v("--map-basin"), mapBorder: v("--map-border"),
      mapHover: v("--map-hover"), ring: v("--ring")
    };
  }

  function setChart(dom, option) {
    var el = typeof dom === "string" ? document.getElementById(dom) : dom;
    if (!el) return null;
    var chart = echarts.getInstanceByDom(el) || echarts.init(el);
    chart.setOption(option, true);
    charts.add(chart);
    return chart;
  }

  function axisCommon(t) {
    return {
      axisLine: { lineStyle: { color: t.axis } },
      axisTick: { show: false },
      axisLabel: { color: t.muted, fontSize: 11 },
      splitLine: { lineStyle: { color: t.grid, type: "solid" } }
    };
  }

  /* keep custom axisLabel/splitLine while inheriting chrome */
  function axis(t, extra) {
    extra = extra || {};
    var base = axisCommon(t);
    var out = Object.assign({}, base, extra);
    out.axisLabel = Object.assign({}, base.axisLabel, extra.axisLabel || {});
    out.splitLine = Object.assign({}, base.splitLine, extra.splitLine || {});
    out.axisLine = Object.assign({}, base.axisLine, extra.axisLine || {});
    return out;
  }

  /* ---------- map ---------- */
  function mapOption(data, opts) {
    opts = opts || {};
    var t = theme();
    var points = data.filter(function (m) { return m.lon != null && m.lat != null; }).map(function (m) {
      return {
        name: m.name, value: [m.lon, m.lat], id: m.id, level: m.level, levelRank: m.levelRank,
        city: m.city, province: m.province, visitors: m.visitors, founded: m.founded
      };
    });
    var regions = BASIN.map(function (full) {
      return { name: full, itemStyle: { areaColor: t.mapBasin } };
    });
    return {
      backgroundColor: "transparent",
      animationDuration: 500,
      tooltip: {
        trigger: "item",
        backgroundColor: t.surface,
        borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        extraCssText: "box-shadow:0 8px 24px rgba(0,0,0,.14);border-radius:8px;",
        formatter: function (p) {
          if (!p.data || !p.data.id) return esc(p.name);
          var d = p.data;
          return '<div style="font-weight:700;color:' + t.strong + ';margin-bottom:4px">' + esc(d.name) + "</div>" +
            '<div style="color:' + t.muted + ';font-size:11px;margin-bottom:5px">' + esc(d.level) + " · " + esc(d.city) + "</div>" +
            '<div><b style="font-size:13px;color:' + t.strong + '">' + fmtWan(d.visitors) + " 万</b> <span style=\"color:" + t.muted + ';font-size:11px">年参观量</span></div>' +
            '<div style="color:' + t.muted + ';font-size:11px;margin-top:2px">成立 ' + (d.founded || "—") + " 年 · 点击查看详情</div>";
        }
      },
      geo: {
        map: "china",
        roam: true,
        layoutCenter: ["50%", "54%"],
        layoutSize: "150%",
        zoom: 1.5,
        center: [108, 37],
        scaleLimit: { min: 1, max: 6 },
        itemStyle: {
          areaColor: t.mapBase,
          borderColor: t.mapBorder,
          borderWidth: 0.7
        },
        emphasis: {
          itemStyle: { areaColor: t.mapHover, borderColor: t.accent, borderWidth: 1 },
          label: { show: false }
        },
        select: { disabled: true },
        regions: regions
      },
      series: [{
        name: "博物馆",
        type: "scatter",
        coordinateSystem: "geo",
        data: points,
        symbolSize: function (val, params) {
          var v = params.data.visitors;
          if (v == null) return 6;
          return Math.max(6, Math.min(24, 5 + Math.sqrt(v) * 0.42));
        },
        itemStyle: {
          color: function (p) { return t.lv[p.data.levelRank] || t.lv[4]; },
          borderColor: t.ring,
          borderWidth: 1.4,
          opacity: 0.95
        },
        emphasis: {
          scale: 1.45,
          itemStyle: { borderColor: t.emphasis, borderWidth: 2.4 },
          label: {
            show: true, position: "top", color: t.strong, fontSize: 11, fontWeight: 600,
            formatter: function (p) { return p.data.name; },
            backgroundColor: t.surface, borderRadius: 4, padding: [3, 6]
          }
        },
        selectedMode: false,
        zlevel: 2
      }],
      graphic: [{
        type: "text", left: 16, bottom: 12,
        style: { text: "黄河流域 9 省区", fill: t.muted, fontSize: 11 }
      }]
    };
  }

  /* ---------- province ranked bar ---------- */
  function provinceBarOption(data, opts) {
    opts = opts || {};
    var t = theme();
    var counts = {};
    data.forEach(function (m) { counts[m.province] = (counts[m.province] || 0) + 1; });
    var rows = Object.keys(counts).map(function (k) { return { name: k, value: counts[k] }; })
      .sort(function (a, b) { return a.value - b.value; });
    return {
      backgroundColor: "transparent",
      grid: { left: 54, right: 46, top: 8, bottom: 8 },
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) { return esc(p.name) + "：<b>" + p.value + "</b> 家"; }
      },
      xAxis: Object.assign({ type: "value", minInterval: 1 }, axisCommon(t)),
      yAxis: Object.assign({
        type: "category", data: rows.map(function (r) { return r.name; }),
        axisLabel: { color: t.text, fontSize: 11.5 }
      }, axisCommon(t), { splitLine: { show: false } }),
      series: [{
        type: "bar",
        data: rows.map(function (r) {
          return {
            value: r.value, name: r.name,
            itemStyle: {
              color: opts.selectedProvince && r.name === opts.selectedProvince ? t.emphasis : t.series,
              borderRadius: [0, 4, 4, 0]
            }
          };
        }),
        barMaxWidth: 20,
        label: {
          show: true, position: "right", color: t.muted, fontSize: 10.5,
          formatter: function (p) { return p.value + " 家"; }
        },
        emphasis: { itemStyle: { color: t.emphasis } }
      }]
    };
  }

  /* ---------- city ranked bar (within a province) ---------- */
  function cityBarOption(data, opts) {
    opts = opts || {};
    var t = theme();
    var counts = {};
    data.forEach(function (m) { counts[m.city] = (counts[m.city] || 0) + 1; });
    var rows = Object.keys(counts).map(function (k) { return { name: k, value: counts[k] }; })
      .sort(function (a, b) { return a.value - b.value; });
    return {
      backgroundColor: "transparent",
      grid: { left: 62, right: 46, top: 8, bottom: 8 },
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) { return esc(p.name) + "：<b>" + p.value + "</b> 家"; }
      },
      xAxis: Object.assign({ type: "value", minInterval: 1 }, axisCommon(t)),
      yAxis: Object.assign({
        type: "category", data: rows.map(function (r) { return r.name; }),
        axisLabel: { color: t.text, fontSize: 11.5 }
      }, axisCommon(t), { splitLine: { show: false } }),
      series: [{
        type: "bar",
        data: rows.map(function (r) {
          return { value: r.value, name: r.name, itemStyle: { color: t.series, borderRadius: [0, 4, 4, 0] } };
        }),
        barMaxWidth: 20,
        label: { show: true, position: "right", color: t.muted, fontSize: 10.5, formatter: function (p) { return p.value + " 家"; } }
      }]
    };
  }

  /* ---------- top museums ---------- */
  function topMuseumsOption(data, opts) {
    opts = opts || {};
    var t = theme();
    var rows = data.filter(function (m) { return m.visitors != null; })
      .sort(function (a, b) { return a.visitors - b.visitors; }).slice(-8);
    var shortName = function (n) { return n.replace(/（.*?）/g, ""); };
    return {
      backgroundColor: "transparent",
      grid: { left: 118, right: 56, top: 6, bottom: 6 },
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) { return esc(p.name) + "：<b>" + fmtWan(p.value) + " 万</b>"; }
      },
      xAxis: Object.assign({ type: "value" }, axisCommon(t), { axisLabel: { show: false }, splitLine: { show: false } }),
      yAxis: Object.assign({
        type: "category", data: rows.map(function (m) { return shortName(m.name); }),
        axisLabel: { color: t.text, fontSize: 10.5, width: 108, overflow: "truncate" }
      }, axisCommon(t), { splitLine: { show: false } }),
      series: [{
        type: "bar",
        data: rows.map(function (m) {
          return { value: m.visitors, name: m.name, id: m.id, itemStyle: { color: t.series, borderRadius: [0, 4, 4, 0] } };
        }),
        barMaxWidth: 14,
        label: {
          show: true, position: "right", color: t.muted, fontSize: 10,
          formatter: function (p) { return fmtWan(p.value) + " 万"; }
        }
      }]
    };
  }

  /* ---------- decade columns ---------- */
  function decadeOption(data, opts) {
    opts = opts || {};
    var t = theme();
    var bins = {};
    for (var d = 1910; d <= 2020; d += 10) bins[d + "s"] = 0;
    data.forEach(function (m) {
      if (m.founded == null) return;
      var k = Math.floor(m.founded / 10) * 10 + "s";
      if (bins[k] == null) bins[k] = 0;
      bins[k]++;
    });
    var cats = Object.keys(bins);
    var vals = cats.map(function (k) { return bins[k]; });
    var max = Math.max.apply(null, vals);
    return {
      backgroundColor: "transparent",
      grid: { left: 42, right: 18, top: 18, bottom: 28 },
      tooltip: {
        trigger: "axis", axisPointer: { type: "shadow" },
        backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (ps) {
          var p = ps[0];
          return p.name.replace("s", " 年代") + "：<b>" + p.value + "</b> 家";
        }
      },
      xAxis: Object.assign({ type: "category", data: cats }, axisCommon(t), { splitLine: { show: false } }),
      yAxis: Object.assign({ type: "value", minInterval: 1, name: "馆数", nameTextStyle: { color: t.muted, fontSize: 10 } }, axisCommon(t)),
      series: [{
        type: "bar",
        data: vals.map(function (v) {
          return { value: v, itemStyle: { color: opts.selectedDecade && v === max ? t.emphasis : t.series, borderRadius: [4, 4, 0, 0] } };
        }),
        barMaxWidth: 24,
        label: {
          show: true, position: "top", color: t.muted, fontSize: 10,
          formatter: function (p) { return p.value === max ? p.value : ""; }
        }
      }]
    };
  }

  /* ---------- type ranked bar ---------- */
  function typeBarOption(data, opts) {
    opts = opts || {};
    var t = theme();
    var counts = {};
    data.forEach(function (m) { counts[m.type] = (counts[m.type] || 0) + 1; });
    var rows = Object.keys(counts).map(function (k) { return { name: k, value: counts[k] }; })
      .sort(function (a, b) { return a.value - b.value; });
    return {
      backgroundColor: "transparent",
      grid: { left: 48, right: 38, top: 6, bottom: 6 },
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) { return esc(p.name) + "：<b>" + p.value + "</b> 家"; }
      },
      xAxis: Object.assign({ type: "value", minInterval: 1 }, axisCommon(t), { axisLabel: { show: false } }),
      yAxis: Object.assign({
        type: "category", data: rows.map(function (r) { return r.name; }),
        axisLabel: { color: t.text, fontSize: 11 }
      }, axisCommon(t), { splitLine: { show: false } }),
      series: [{
        type: "bar",
        data: rows.map(function (r) {
          return {
            value: r.value, name: r.name,
            itemStyle: { color: opts.selectedType && r.name === opts.selectedType ? t.emphasis : t.series, borderRadius: [0, 4, 4, 0] }
          };
        }),
        barMaxWidth: 18,
        label: { show: true, position: "right", color: t.muted, fontSize: 10, formatter: function (p) { return p.value + " 家"; } }
      }]
    };
  }

  /* ---------- M1 province × type stacked bars ---------- */
  function provinceTypeOption(data) {
    var t = theme();
    var types = ["综合", "专题", "遗址", "历史", "革命", "艺术"];
    var provs = Array.from(new Set(data.map(function (m) { return m.province; })))
      .sort(function (a, b) { return BASIN_ORDER.indexOf(a) - BASIN_ORDER.indexOf(b); });
    var series = types.map(function (ty, idx) {
      return {
        name: ty, type: "bar", stack: "total", barMaxWidth: 18,
        itemStyle: { color: t.cat[idx], borderColor: t.surface, borderWidth: 1 },
        emphasis: { focus: "series" },
        data: provs.map(function (p) {
          return data.filter(function (m) { return m.province === p && m.type === ty; }).length;
        })
      };
    });
    return {
      backgroundColor: "transparent",
      grid: { left: 48, right: 24, top: 38, bottom: 16 },
      legend: { top: 0, left: 0, itemWidth: 9, itemHeight: 9, itemGap: 10, textStyle: { color: t.muted, fontSize: 10 } },
      tooltip: {
        trigger: "axis", axisPointer: { type: "shadow" },
        backgroundColor: t.surface, borderColor: t.grid, textStyle: { color: t.text, fontSize: 12 },
        formatter: function (ps) {
          var total = 0;
          var rows = ps.map(function (p) { total += p.value; return p.marker + p.seriesName + " <b>" + p.value + "</b> 家"; }).join("<br>");
          return "<b>" + esc(ps[0].name) + "</b>（共 " + total + " 家）<br>" + rows;
        }
      },
      xAxis: axis(t, { type: "value", minInterval: 1 }),
      yAxis: axis(t, {
        type: "category", data: provs, axisLabel: { color: t.text, fontSize: 11 }, splitLine: { show: false }
      }),
      series: series
    };
  }

  /* ---------- M1 city visitors top 10 ---------- */
  function cityTopOption(data) {
    var t = theme();
    var agg = {};
    data.forEach(function (m) {
      if (m.visitors == null) return;
      var key = m.province + "|" + m.city;
      if (!agg[key]) agg[key] = { name: m.city, province: m.province, value: 0 };
      agg[key].value += m.visitors;
    });
    var rows = Object.keys(agg).map(function (k) { return agg[k]; })
      .sort(function (a, b) { return a.value - b.value; }).slice(-10);
    return {
      backgroundColor: "transparent",
      grid: { left: 72, right: 78, top: 8, bottom: 12 },
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) {
          return '<div style="font-weight:700;color:' + t.strong + '">' + esc(p.name) + " · " + esc(p.data.province) + "</div>" +
            '<div style="margin-top:3px"><b>' + fmtWan(p.value) + ' 万</b> <span style="color:' + t.muted + ';font-size:11px">样本馆参观量合计</span></div>';
        }
      },
      xAxis: axis(t, { type: "value", axisLabel: { show: false }, splitLine: { show: false } }),
      yAxis: axis(t, {
        type: "category", data: rows.map(function (r) { return r.name; }),
        axisLabel: { color: t.text, fontSize: 11 }, splitLine: { show: false }
      }),
      series: [{
        type: "bar",
        data: rows.map(function (r) {
          return { name: r.name, value: r.value, province: r.province, itemStyle: { color: t.series, borderRadius: [0, 4, 4, 0] } };
        }),
        barMaxWidth: 18,
        label: {
          show: true, position: "right", color: t.muted, fontSize: 10,
          formatter: function (p) { return fmtWan(p.value) + " 万"; }
        }
      }]
    };
  }

  /* ---------- M2 city aggregates ---------- */
  function normCity(s) {
    s = (s || "").trim();
    s = s.replace(/(回族自治州|藏族自治州|蒙古族自治州|自治州)$/, "");
    s = s.replace(/(市|地区|盟)$/, "");
    return s;
  }
  function median(nums) {
    if (!nums.length) return null;
    var s = nums.slice().sort(function (a, b) { return a - b; });
    var mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }
  function pearson(xs, ys) {
    if (xs.length < 3 || xs.length !== ys.length) return null;
    var mx = xs.reduce(function (a, b) { return a + b; }, 0) / xs.length;
    var my = ys.reduce(function (a, b) { return a + b; }, 0) / ys.length;
    var num = 0, dx = 0, dy = 0;
    for (var i = 0; i < xs.length; i++) {
      num += (xs[i] - mx) * (ys[i] - my);
      dx += Math.pow(xs[i] - mx, 2);
      dy += Math.pow(ys[i] - my, 2);
    }
    return dx && dy ? num / Math.sqrt(dx * dy) : null;
  }
  function zScores(values) {
    var mu = values.reduce(function (a, b) { return a + b; }, 0) / values.length;
    var sd = Math.sqrt(values.reduce(function (a, b) { return a + Math.pow(b - mu, 2); }, 0) / values.length);
    return values.map(function (v) { return sd ? (v - mu) / sd : 0; });
  }
  function aggregateCities(museums, filters) {
    filters = filters || {};
    var groups = {};
    museums.forEach(function (m) {
      if (filters.province && m.province !== filters.province) return;
      if (filters.type && m.type !== filters.type) return;
      if (filters.level && m.level !== filters.level) return;
      if (filters.q) {
        var q = filters.q.toLowerCase();
        if ((m.name + " " + m.city + " " + m.province).toLowerCase().indexOf(q) < 0) return;
      }
      var key = m.province + "|" + normCity(m.city);
      var g = groups[key];
      if (!g) {
        g = groups[key] = {
          province: m.province, city: m.city, count: 0,
          visitors: 0, visitorCount: 0, exhibitions: 0, deep: 0
        };
      }
      g.count++;
      if (m.visitors != null) { g.visitors += m.visitors; g.visitorCount++; }
      if (m.exhibitions != null) g.exhibitions += m.exhibitions;
      if (m.deep) g.deep++;
    });

    var regions = window.REGIONS || [];
    var out = Object.keys(groups).map(function (k) {
      var g = groups[k];
      var r = regions.find(function (x) {
        return x.level === "地级" && x.province === g.province && normCity(x.city) === normCity(g.city);
      });
      return Object.assign({}, g, {
        gdp: r ? r.gdp : null, gdpYear: r ? r.gdpYear : null,
        tourism: r ? r.tourism : null, tourismYear: r ? r.tourismYear : null,
        income: r ? r.income : null, pop: r ? r.pop : null,
        perCapitaGdp: r ? r.perCapitaGdp : null, tourismShare: r ? r.tourismShare : null
      });
    });

    var valid = out.filter(function (c) { return c.gdp > 0 && c.visitors > 0; });
    if (valid.length >= 3) {
      var zg = zScores(valid.map(function (c) { return c.gdp; }));
      var zv = zScores(valid.map(function (c) { return c.visitors; }));
      valid.forEach(function (c, i) {
        c.zGdp = zg[i]; c.zVisitors = zv[i]; c.mismatch = zv[i] - zg[i];
      });
    } else {
      out.forEach(function (c) { c.mismatch = null; });
    }
    out.sort(function (a, b) { return (b.visitors || 0) - (a.visitors || 0); });
    return out;
  }

  /* ---------- M2 charts ---------- */
  function m2ScatterOption(cities) {
    var t = theme();
    var pts = cities.filter(function (c) { return c.gdp > 0 && c.visitors > 0; });
    var gdps = pts.map(function (c) { return c.gdp; });
    var viss = pts.map(function (c) { return c.visitors; });
    var medG = median(gdps), medV = median(viss);
    var xMin = Math.max(10, Math.floor(Math.min.apply(null, gdps) / 100) * 100);
    var xMax = Math.max(30000, Math.ceil(Math.max.apply(null, gdps) / 1000) * 1000);
    var yMin = Math.max(1, Math.floor(Math.min.apply(null, viss)));
    var yMax = Math.ceil(Math.max.apply(null, viss) / 100) * 100;
    return {
      backgroundColor: "transparent",
      grid: { left: 62, right: 24, top: 22, bottom: 46 },
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) {
          var d = p.data;
          return '<div style="font-weight:700;color:' + t.strong + '">' + esc(d.name) + " · " + esc(d.province) + "</div>" +
            '<div style="margin-top:4px"><b>' + fmt(d.visitors, 1) + ' 万</b> <span style="color:' + t.muted + ';font-size:11px">年参观量合计</span></div>' +
            '<div><b>' + fmt(d.gdp, 0) + ' 亿</b> <span style="color:' + t.muted + ';font-size:11px">城市 GDP</span></div>' +
            '<div style="color:' + t.muted + ';font-size:11px;margin-top:2px">' + d.count + " 家馆 · 错位 " + (d.mismatch != null ? (d.mismatch > 0 ? "+" : "") + d.mismatch.toFixed(2) + "σ" : "—") + "</div>";
        }
      },
      xAxis: axis(t, {
        type: "log", min: xMin, max: xMax, name: "城市 GDP（亿元，对数）",
        nameLocation: "middle", nameGap: 30, nameTextStyle: { color: t.muted, fontSize: 10.5 },
        axisLabel: { formatter: function (v) { return v >= 10000 ? fmt(v / 10000, 0) + "万" : fmt(v, 0); } }
      }),
      yAxis: axis(t, {
        type: "log", min: yMin, max: yMax, name: "年参观量合计（万人次，对数）",
        nameLocation: "middle", nameGap: 40, nameTextStyle: { color: t.muted, fontSize: 10.5 }
      }),
      series: [{
        type: "scatter",
        data: pts.map(function (c) {
          return {
            name: c.city, province: c.province, value: [c.gdp, c.visitors],
            gdp: c.gdp, visitors: c.visitors, count: c.count, mismatch: c.mismatch
          };
        }),
        symbolSize: function (v, p) { return Math.min(28, 8 + p.data.count * 4.5); },
        itemStyle: { color: t.series, borderColor: t.ring, borderWidth: 1.5, opacity: 0.9 },
        emphasis: { itemStyle: { color: t.emphasis, borderWidth: 2 }, scale: 1.3 },
        label: {
          show: true, position: "right", color: t.text, fontSize: 10.5,
          formatter: function (p) {
            var d = p.data;
            return (d.visitors >= 300 || d.gdp >= 10000 || d.count >= 4) ? d.name : "";
          }
        },
        labelLayout: { hideOverlap: true },
        markLine: {
          silent: true, symbol: "none",
          lineStyle: { color: t.axis, type: "solid", width: 1 },
          label: { show: false },
          data: [{ xAxis: medG }, { yAxis: medV }]
        },
        markArea: {
          silent: true,
          label: { show: false },
          data: [
            [{ xAxis: medG, yAxis: medV, itemStyle: { color: "rgba(51,140,237,.055)" } }, { xAxis: xMax, yAxis: yMax }],
            [{ xAxis: xMin, yAxis: medV, itemStyle: { color: "rgba(192,122,58,.06)" } }, { xAxis: medG, yAxis: yMax }],
            [{ xAxis: medG, yAxis: yMin, itemStyle: { color: "rgba(176,58,46,.055)" } }, { xAxis: xMax, yAxis: medV }],
            [{ xAxis: xMin, yAxis: yMin, itemStyle: { color: "rgba(122,106,88,.04)" } }, { xAxis: medG, yAxis: medV }]
          ]
        }
      }]
    };
  }

  function m2MismatchOption(cities) {
    var t = theme();
    var rows = cities.filter(function (c) { return c.mismatch != null; })
      .sort(function (a, b) { return a.mismatch - b.mismatch; });
    if (rows.length > 20) rows = rows.slice(0, 10).concat(rows.slice(-10));
    rows.sort(function (a, b) { return a.mismatch - b.mismatch; });
    var maxAbs = Math.max.apply(null, rows.map(function (r) { return Math.abs(r.mismatch); }).concat([1]));
    return {
      backgroundColor: "transparent",
      grid: { left: 62, right: 46, top: 8, bottom: 24 },
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) {
          var d = p.data;
          return '<div style="font-weight:700;color:' + t.strong + '">' + esc(d.name) + " · " + esc(d.province) + "</div>" +
            '<div style="margin-top:3px"><b>' + (d.value > 0 ? "+" : "") + d.value.toFixed(2) + 'σ</b> <span style="color:' + t.muted + ';font-size:11px">热度 − 经济</span></div>' +
            '<div style="color:' + t.muted + ';font-size:11px">' + d.count + " 家馆 · " + fmt(d.visitors, 1) + " 万人次 · " + fmt(d.gdp, 0) + " 亿元</div>";
        }
      },
      xAxis: axis(t, {
        type: "value", min: -maxAbs * 1.18, max: maxAbs * 1.18,
        axisLabel: { formatter: function (v) { return Math.abs(v) < 1e-9 ? "0" : v.toFixed(1); } }
      }),
      yAxis: axis(t, {
        type: "category", data: rows.map(function (r) { return r.city; }),
        axisLabel: { color: t.text, fontSize: 10.5 }, splitLine: { show: false }
      }),
      series: [{
        type: "bar",
        data: rows.map(function (r) {
          return {
            name: r.city, value: r.mismatch, province: r.province,
            count: r.count, visitors: r.visitors, gdp: r.gdp,
            itemStyle: { color: r.mismatch >= 0 ? t.series : t.red, borderRadius: r.mismatch >= 0 ? [0, 4, 4, 0] : [4, 0, 0, 4] },
            label: {
              show: Math.abs(r.mismatch) >= 1.2,
              position: r.mismatch >= 0 ? "right" : "left",
              color: t.muted, fontSize: 10,
              formatter: (r.mismatch > 0 ? "+" : "") + r.mismatch.toFixed(1)
            }
          };
        }),
        barMaxWidth: 16,
        markLine: {
          silent: true, symbol: "none",
          lineStyle: { color: t.axis, type: "solid", width: 1 },
          label: { show: false }, data: [{ xAxis: 0 }]
        }
      }]
    };
  }

  function m2SupplyOption(cities) {
    var t = theme();
    var pts = cities.filter(function (c) { return c.gdp > 0 && c.count > 0; });
    var gdps = pts.map(function (c) { return c.gdp; });
    var xMin = Math.max(10, Math.floor(Math.min.apply(null, gdps) / 100) * 100);
    var xMax = Math.max(30000, Math.ceil(Math.max.apply(null, gdps) / 1000) * 1000);
    return {
      backgroundColor: "transparent",
      grid: { left: 54, right: 40, top: 20, bottom: 46 },
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) {
          var d = p.data;
          return '<div style="font-weight:700;color:' + t.strong + '">' + esc(d.name) + " · " + esc(d.province) + "</div>" +
            '<div style="margin-top:3px"><b>' + d.count + ' 家</b> <span style="color:' + t.muted + ';font-size:11px">博物馆</span></div>' +
            '<div><b>' + fmt(d.gdp, 0) + ' 亿</b> <span style="color:' + t.muted + ';font-size:11px">城市 GDP</span></div>' +
            '<div style="color:' + t.muted + ';font-size:11px">' + fmt(d.visitors, 1) + " 万人次</div>";
        }
      },
      xAxis: axis(t, {
        type: "log", min: xMin, max: xMax, name: "城市 GDP（亿元，对数）",
        nameLocation: "middle", nameGap: 30, nameTextStyle: { color: t.muted, fontSize: 10.5 },
        axisLabel: { formatter: function (v) { return v >= 10000 ? fmt(v / 10000, 0) + "万" : fmt(v, 0); } }
      }),
      yAxis: axis(t, {
        type: "value", min: 0, max: Math.max.apply(null, pts.map(function (c) { return c.count; })) + 1,
        minInterval: 1, name: "馆数", nameTextStyle: { color: t.muted, fontSize: 10 }
      }),
      series: [{
        type: "scatter",
        data: pts.map(function (c) {
          return {
            name: c.city, province: c.province, value: [c.gdp, c.count],
            gdp: c.gdp, count: c.count, visitors: c.visitors
          };
        }),
        symbolSize: function (v, p) { return Math.min(26, 8 + Math.sqrt(p.data.visitors || 0) * 0.5); },
        itemStyle: { color: t.series, borderColor: t.ring, borderWidth: 1.5, opacity: 0.9 },
        emphasis: { itemStyle: { color: t.emphasis, borderWidth: 2 }, scale: 1.3 },
        label: {
          show: true, position: "right", color: t.text, fontSize: 10.5,
          formatter: function (p) { var d = p.data; return (d.count >= 4 || d.gdp >= 10000) ? d.name : ""; }
        },
        labelLayout: { hideOverlap: true }
      }]
    };
  }

  function m2TourismOption(cities) {
    var t = theme();
    var rows = cities.filter(function (c) { return c.tourismShare != null; })
      .sort(function (a, b) { return a.tourismShare - b.tourismShare; }).slice(-12);
    return {
      backgroundColor: "transparent",
      grid: { left: 62, right: 46, top: 8, bottom: 16 },
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) {
          var d = p.data;
          return '<div style="font-weight:700;color:' + t.strong + '">' + esc(d.name) + " · " + esc(d.province) + "</div>" +
            '<div style="margin-top:3px"><b>' + p.value.toFixed(1) + '%</b> <span style="color:' + t.muted + ';font-size:11px">旅游收入占 GDP</span></div>' +
            '<div style="color:' + t.muted + ';font-size:11px">旅游收入 ' + fmt(d.tourism, 0) + " 亿元</div>";
        }
      },
      xAxis: axis(t, { type: "value", axisLabel: { formatter: "{value}%" } }),
      yAxis: axis(t, {
        type: "category", data: rows.map(function (r) { return r.city; }),
        axisLabel: { color: t.text, fontSize: 10.5 }, splitLine: { show: false }
      }),
      series: [{
        type: "bar",
        data: rows.map(function (r) {
          return {
            name: r.city, province: r.province, value: r.tourismShare,
            tourism: r.tourism, itemStyle: { color: t.series, borderRadius: [0, 4, 4, 0] }
          };
        }),
        barMaxWidth: 16,
        label: { show: true, position: "right", color: t.muted, fontSize: 10, formatter: function (p) { return p.value.toFixed(1) + "%"; } }
      }]
    };
  }

  /* ---------- M3 province aggregates ---------- */
  function provinceAggregates(museums) {
    var groups = {};
    museums.forEach(function (m) {
      var g = groups[m.province];
      if (!g) g = groups[m.province] = { province: m.province, count: 0, visitors: 0, first: 0, lon: 0, lat: 0, types: {} };
      g.count++;
      if (m.visitors != null) g.visitors += m.visitors;
      if (m.level === "一级") g.first++;
      if (m.lon != null) { g.lon += m.lon; g.lat += m.lat; }
      g.types[m.type] = (g.types[m.type] || 0) + 1;
    });
    var regions = window.REGIONS || [];
    var out = Object.keys(groups).map(function (p) {
      var g = groups[p];
      var r = regions.find(function (x) { return x.level === "省级" && x.province === p; });
      var pop = r ? r.pop : null;
      g.lon /= g.count; g.lat /= g.count;
      return Object.assign({}, g, {
        pop: pop,
        gdp: r ? r.gdp : null,
        gdpPerCap: r ? r.perCapitaGdp : null,
        tourismShare: r ? r.tourismShare : null,
        perMillion: pop ? g.count / (pop / 100) : null,
        visPerCap: pop ? g.visitors / pop : null,
        firstShare: g.count ? g.first / g.count : null,
        avgVisits: g.count ? g.visitors / g.count : null
      });
    });
    out.sort(function (a, b) { return BASIN_ORDER.indexOf(a.province) - BASIN_ORDER.indexOf(b.province); });
    return out;
  }

  function haversine(a, b) {
    var R = 6371, rad = Math.PI / 180;
    var la1 = a.lat * rad, lo1 = a.lon * rad, la2 = b.lat * rad, lo2 = b.lon * rad;
    var d = 2 * R * Math.asin(Math.sqrt(Math.pow(Math.sin((la2 - la1) / 2), 2) + Math.cos(la1) * Math.cos(la2) * Math.pow(Math.sin((lo2 - lo1) / 2), 2)));
    return d;
  }

  function synergyPairs(provs, weights) {
    weights = weights || [1, 1, 1];
    var wsum = (weights[0] || 0) + (weights[1] || 0) + (weights[2] || 0);
    if (!(wsum > 0)) { weights = [1, 1, 1]; wsum = 3; }
    var pairs = [], maxD = 0;
    for (var i = 0; i < provs.length; i++) {
      for (var j = i + 1; j < provs.length; j++) {
        var a = provs[i], b = provs[j];
        var d = haversine(a, b);
        var ts = Array.from(new Set(Object.keys(a.types).concat(Object.keys(b.types))));
        var av = ts.map(function (t) { return a.types[t] || 0; });
        var bv = ts.map(function (t) { return b.types[t] || 0; });
        var dot = av.reduce(function (s, v, k) { return s + v * bv[k]; }, 0);
        var na = Math.sqrt(av.reduce(function (s, v) { return s + v * v; }, 0));
        var nb = Math.sqrt(bv.reduce(function (s, v) { return s + v * v; }, 0));
        var cos = na && nb ? dot / (na * nb) : 0;
        pairs.push({ a: a.province, b: b.province, distance: d, complement: 1 - cos, econAvg: (a.gdpPerCap + b.gdpPerCap) / 2 });
        if (d > maxD) maxD = d;
      }
    }
    var econs = pairs.map(function (p) { return p.econAvg; });
    var emin = Math.min.apply(null, econs), emax = Math.max.apply(null, econs);
    pairs.forEach(function (p) {
      p.proximity = 1 - p.distance / maxD;
      p.econ = (p.econAvg - emin) / (emax - emin);
      p.score = (p.proximity * weights[0] + p.complement * weights[1] + p.econ * weights[2]) / wsum;
    });
    pairs.sort(function (x, y) { return y.score - x.score; });
    return pairs;
  }

  /* ---------- M3 charts ---------- */
  function m3HeatmapOption(provs) {
    var t = theme();
    var indicators = [
      { key: "perMillion", label: "密度/百万人", fmt: function (v) { return fmt(v, 2); } },
      { key: "visPerCap", label: "人均参观", fmt: function (v) { return fmt(v, 2) + " 次"; } },
      { key: "firstShare", label: "一级馆占比", fmt: function (v) { return pct(v * 100, 0); } },
      { key: "avgVisits", label: "馆均参观", fmt: function (v) { return fmt(v, 1) + " 万"; } },
      { key: "gdpPerCap", label: "人均GDP", fmt: function (v) { return fmt(v, 2) + " 万元"; } },
      { key: "tourismShare", label: "旅游占GDP", fmt: function (v) { return pct(v, 1); } }
    ];
    var data = [];
    indicators.forEach(function (ind, xi) {
      var vals = provs.map(function (p) { return p[ind.key]; });
      var zs = zScores(vals);
      provs.forEach(function (p, yi) {
        data.push({
          value: [xi, yi, zs[yi]],
          raw: p[ind.key],
          province: p.province,
          indicator: ind.label,
          fmt: ind.fmt
        });
      });
    });
    return {
      backgroundColor: "transparent",
      grid: { left: 58, right: 18, top: 34, bottom: 54 },
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) {
          var d = p.data;
          return '<div style="font-weight:700;color:' + t.strong + '">' + esc(d.province) + "</div>" +
            '<div style="color:' + t.muted + ';font-size:11px;margin-bottom:3px">' + esc(d.indicator) + "</div>" +
            "<b>" + d.fmt(d.raw) + "</b>　<span style=\"color:" + t.muted + ";font-size:11px\">z = " + d.value[2].toFixed(2) + "</span>";
        }
      },
      xAxis: axis(t, {
        type: "category", data: indicators.map(function (i) { return i.label; }),
        splitArea: { show: false }, axisLabel: { color: t.text, fontSize: 10, lineHeight: 12, interval: 0 }
      }),
      yAxis: axis(t, {
        type: "category", inverse: true, data: provs.map(function (p) { return p.province; }),
        splitArea: { show: false }, axisLabel: { color: t.text, fontSize: 11 }
      }),
      visualMap: {
        min: -2.5, max: 2.5, calculable: false, orient: "horizontal",
        left: "center", bottom: 0, itemWidth: 12, itemHeight: 120,
        text: ["高", "低"], textStyle: { color: t.muted, fontSize: 10 },
        inRange: { color: [t.red, t.grid, t.series] }
      },
      series: [{
        type: "heatmap",
        data: data,
        label: { show: false },
        itemStyle: { borderColor: t.surface, borderWidth: 2 },
        emphasis: { itemStyle: { borderColor: t.emphasis, borderWidth: 2 } }
      }]
    };
  }

  function m3ScatterOption(provs) {
    var t = theme();
    return {
      backgroundColor: "transparent",
      grid: { left: 58, right: 24, top: 20, bottom: 48 },
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) {
          var d = p.data;
          return '<div style="font-weight:700;color:' + t.strong + '">' + esc(d.name) + "</div>" +
            '<div style="margin-top:3px"><b>' + fmt(d.perMillion, 2) + '</b> <span style="color:' + t.muted + ';font-size:11px">样本馆 / 百万人</span></div>' +
            '<div><b>' + fmt(d.gdpPerCap, 2) + '</b> <span style="color:' + t.muted + ';font-size:11px">人均 GDP 万元</span></div>' +
            '<div style="color:' + t.muted + ';font-size:11px">' + d.count + " 家馆 · " + fmt(d.visitors, 1) + " 万人次</div>";
        }
      },
      xAxis: axis(t, {
        type: "value", name: "人均 GDP（万元）", nameLocation: "middle", nameGap: 30,
        nameTextStyle: { color: t.muted, fontSize: 10.5 },
        axisLabel: { formatter: function (v) { return fmt(v, 0); } }
      }),
      yAxis: axis(t, {
        type: "value", name: "样本馆密度（每百万人）", nameLocation: "middle", nameGap: 38,
        nameTextStyle: { color: t.muted, fontSize: 10.5 },
        axisLabel: { formatter: function (v) { return fmt(v, 1); } }
      }),
      series: [{
        type: "scatter",
        data: provs.map(function (p) {
          return {
            name: p.province, value: [p.gdpPerCap, p.perMillion],
            gdpPerCap: p.gdpPerCap, perMillion: p.perMillion, count: p.count, visitors: p.visitors
          };
        }),
        symbolSize: function (v, p) { return Math.min(30, 10 + p.data.count * 2.6); },
        itemStyle: { color: t.series, borderColor: t.ring, borderWidth: 1.5, opacity: 0.9 },
        emphasis: { itemStyle: { color: t.emphasis, borderWidth: 2 }, scale: 1.25 },
        label: {
          show: true, position: "right", color: t.text, fontSize: 11,
          formatter: function (p) { return p.data.name; }
        },
        labelLayout: { hideOverlap: true }
      }]
    };
  }

  function m3SynergyOption(pairs) {
    var t = theme();
    var rows = pairs.slice(0, 10).slice().reverse();
    var maxScore = Math.max.apply(null, rows.map(function (p) { return p.score; }).concat([0.5]));
    var maxX = Math.max(0.7, Math.ceil(maxScore * 1.1 * 10) / 10);
    return {
      backgroundColor: "transparent",
      grid: { left: 98, right: 50, top: 8, bottom: 24 },
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) {
          var d = p.data;
          return '<div style="font-weight:700;color:' + t.strong + '">' + esc(d.name) + "</div>" +
            '<div style="margin-top:3px"><b>' + d.value.toFixed(3) + '</b> <span style="color:' + t.muted + ';font-size:11px">协同潜力（0–1）</span></div>' +
            '<div style="color:' + t.muted + ';font-size:11px">空间邻近 ' + d.prox.toFixed(2) + " · 类型互补 " + d.comp.toFixed(2) + " · 经济支撑 " + d.econ.toFixed(2) + "</div>" +
            '<div style="color:' + t.muted + ';font-size:11px">中心距离 ' + fmt(d.distance, 0) + " km</div>";
        }
      },
      xAxis: axis(t, { type: "value", min: 0, max: maxX, axisLabel: { formatter: function (v) { return v.toFixed(2); } } }),
      yAxis: axis(t, {
        type: "category", data: rows.map(function (p) { return p.a + "—" + p.b; }),
        axisLabel: { color: t.text, fontSize: 10.5 }, splitLine: { show: false }
      }),
      series: [{
        type: "bar",
        data: rows.map(function (p) {
          return {
            name: p.a + "—" + p.b, value: p.score, prox: p.proximity, comp: p.complement,
            econ: p.econ, distance: p.distance,
            itemStyle: { color: t.series, borderRadius: [0, 4, 4, 0] }
          };
        }),
        barMaxWidth: 18,
        label: {
          show: true, position: "right", color: t.muted, fontSize: 10,
          formatter: function (p) { return p.value.toFixed(2); }
        }
      }]
    };
  }

  function m3NetworkOption(provs, pairs) {
    var t = theme();
    var lons = provs.map(function (p) { return p.lon; });
    var lats = provs.map(function (p) { return p.lat; });
    var minLon = Math.min.apply(null, lons), maxLon = Math.max.apply(null, lons);
    var minLat = Math.min.apply(null, lats), maxLat = Math.max.apply(null, lats);
    var nodes = provs.map(function (p) {
      return {
        name: p.province,
        x: (p.lon - minLon) / (maxLon - minLon || 1) * 1000,
        y: (maxLat - p.lat) / (maxLat - minLat || 1) * 620,
        count: p.count, visitors: p.visitors,
        symbolSize: 16 + p.count * 3.6,
        itemStyle: { color: t.series, borderColor: t.ring, borderWidth: 2 },
        label: { show: true, position: "bottom", color: t.text, fontSize: 11, fontWeight: 600 }
      };
    });
    var links = pairs.slice(0, 12).map(function (p) {
      return {
        source: p.a, target: p.b, value: p.score,
        proximity: p.proximity, complement: p.complement, econ: p.econ,
        lineStyle: {
          width: 1 + p.score * 5.5,
          color: p.score >= 0.55 ? t.emphasis : t.series,
          opacity: 0.25 + p.score * 0.55,
          curveness: 0.12
        }
      };
    });
    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) {
          if (p.dataType === "edge") {
            var d = p.data;
            return '<div style="font-weight:700;color:' + t.strong + '">' + esc(d.source) + "—" + esc(d.target) + "</div>" +
              '<div style="margin-top:3px"><b>' + d.value.toFixed(3) + '</b> <span style="color:' + t.muted + ';font-size:11px">协同得分</span></div>' +
              '<div style="color:' + t.muted + ';font-size:11px">空间 ' + d.proximity.toFixed(2) + " · 互补 " + d.complement.toFixed(2) + " · 经济 " + d.econ.toFixed(2) + "</div>";
          }
          var n = p.data;
          return '<div style="font-weight:700;color:' + t.strong + '">' + esc(n.name) + "</div>" +
            '<div style="margin-top:3px"><b>' + n.count + ' 家</b> <span style="color:' + t.muted + ';font-size:11px">样本馆</span></div>' +
            '<div><b>' + fmt(n.visitors || 0, 1) + ' 万</b> <span style="color:' + t.muted + ';font-size:11px">年参观量</span></div>' +
            '<div style="color:' + t.muted + ';font-size:11px">点击查看该省馆</div>';
        }
      },
      series: [{
        type: "graph", layout: "none", roam: true, draggable: false,
        data: nodes, links: links,
        edgeSymbol: ["none", "none"],
        emphasis: { focus: "adjacency", lineStyle: { width: 5 }, itemStyle: { borderColor: t.emphasis, borderWidth: 3 } },
        lineStyle: { color: t.series, opacity: 0.35, curveness: 0.12 },
        label: { show: true, position: "bottom", color: t.text, fontSize: 11, fontWeight: 600 }
      }]
    };
  }

  function m3RankOption(provs) {
    var t = theme();
    var rows = provs.slice().sort(function (a, b) { return a.visPerCap - b.visPerCap; });
    var max = Math.max.apply(null, rows.map(function (p) { return p.visPerCap; }));
    return {
      backgroundColor: "transparent",
      grid: { left: 54, right: 50, top: 8, bottom: 8 },
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) {
          var d = p.data;
          return esc(d.name) + "：<b>" + fmt(p.value, 3) + "</b> 次/人<br><span style=\"color:" + t.muted + ";font-size:11px\">" + fmt(d.visitors, 1) + " 万人次 / " + fmt(d.pop, 0) + " 万人</span>";
        }
      },
      xAxis: axis(t, { type: "value", axisLabel: { formatter: function (v) { return fmt(v, 1); } } }),
      yAxis: axis(t, {
        type: "category", data: rows.map(function (p) { return p.province; }),
        axisLabel: { color: t.text, fontSize: 11 }, splitLine: { show: false }
      }),
      series: [{
        type: "bar",
        data: rows.map(function (p) {
          return {
            name: p.province, value: p.visPerCap, visitors: p.visitors, pop: p.pop,
            itemStyle: { color: p.visPerCap === max ? t.emphasis : t.series, borderRadius: [0, 4, 4, 0] }
          };
        }),
        barMaxWidth: 20,
        label: { show: true, position: "right", color: t.muted, fontSize: 10, formatter: function (p) { return fmt(p.value, 2); } }
      }]
    };
  }

  /* ---------- M4 collection ---------- */
  var CATEGORY_GROUPS = [
    { name: "陶瓷", test: /陶|瓷/ },
    { name: "青铜器", test: /青铜|铜器|铜印|铜俑|铜镜|铜钟/ },
    { name: "玉石/石刻", test: /玉|石器|石造像|石刻|碑/ },
    { name: "简牍/钱币", test: /简牍|钱币|纸币|银币|金币/ },
    { name: "书画/古籍", test: /书画|绘画|写经|书法|古籍|善本|文书/ },
    { name: "壁画/造像", test: /壁画|唐卡|造像|佛像/ },
    { name: "金银器", test: /金银|金器|银器|金属|鎏金/ },
    { name: "民族民俗", test: /民族|民俗|服饰|纺织|丝织|藏医药|藏药|棺板画/ },
    { name: "革命文物", test: /革命|红军/ },
    { name: "古生物", test: /化石|古生物|恐龙|标本/ }
  ];

  function shortMuseumName(n) {
    return (n || "").replace(/（.*?）/g, "");
  }

  function groupCategories(m) {
    var out = new Set();
    (m.categories || []).forEach(function (c) {
      var hit = false;
      CATEGORY_GROUPS.forEach(function (g) {
        if (!hit && g.test.test(c)) { out.add(g.name); hit = true; }
      });
      if (!hit) out.add("其他");
    });
    return out;
  }

  function m4CollectionOption(museums) {
    var t = theme();
    var rows = museums.filter(function (m) { return m.deep && m.collectionTotal; })
      .sort(function (a, b) { return a.collectionTotal - b.collectionTotal; });
    var compact = function (v) {
      if (v >= 1e4) return fmt(v / 1e4, v / 1e4 >= 100 ? 0 : 1) + "万";
      return fmt(v, 0);
    };
    return {
      backgroundColor: "transparent",
      grid: { left: 120, right: 62, top: 8, bottom: 44 },
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) {
          var d = p.data;
          return '<div style="font-weight:700;color:' + t.strong + '">' + esc(d.name) + "</div>" +
            '<div style="margin-top:3px"><b>' + fmt(d.value, 0) + '</b> <span style="color:' + t.muted + ';font-size:11px">件/套（' + (d.year || "—") + "）</span></div>" +
            '<div style="color:' + t.muted + ';font-size:11px">' + esc(d.province) + " · " + esc(d.city) + "</div>";
        }
      },
      xAxis: axis(t, {
        type: "log", min: 1000, max: 3000000, name: "藏品总量（对数）",
        nameLocation: "middle", nameGap: 30, nameTextStyle: { color: t.muted, fontSize: 10 },
        axisLabel: { formatter: compact }
      }),
      yAxis: axis(t, {
        type: "category", data: rows.map(function (m) { return shortMuseumName(m.name); }),
        axisLabel: { color: t.text, fontSize: 10.5, width: 112, overflow: "truncate" },
        splitLine: { show: false }
      }),
      series: [{
        type: "bar",
        data: rows.map(function (m) {
          return {
            name: shortMuseumName(m.name), value: m.collectionTotal, year: m.collectionYear,
            province: m.province, city: m.city, id: m.id,
            itemStyle: { color: t.series, borderRadius: [0, 4, 4, 0] }
          };
        }),
        barMaxWidth: 16,
        label: { show: true, position: "right", color: t.muted, fontSize: 10, formatter: function (p) { return compact(p.value); } }
      }]
    };
  }

  function m4ShareOption(museums) {
    var t = theme();
    var rows = museums.filter(function (m) { return m.deep && m.preciousShare != null; })
      .sort(function (a, b) { return a.preciousShare - b.preciousShare; });
    var max = Math.max.apply(null, rows.map(function (m) { return m.preciousShare; }));
    return {
      backgroundColor: "transparent",
      grid: { left: 120, right: 54, top: 8, bottom: 22 },
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) {
          var d = p.data;
          return '<div style="font-weight:700;color:' + t.strong + '">' + esc(d.name) + "</div>" +
            '<div style="margin-top:3px"><b>' + p.value.toFixed(2) + '%</b> <span style="color:' + t.muted + ';font-size:11px">珍贵文物占比</span></div>' +
            '<div style="color:' + t.muted + ';font-size:11px">珍贵 ' + fmt(d.precious, 0) + " / 总量 " + fmt(d.total, 0) + "</div>";
        }
      },
      xAxis: axis(t, { type: "value", axisLabel: { formatter: "{value}%" } }),
      yAxis: axis(t, {
        type: "category", data: rows.map(function (m) { return shortMuseumName(m.name); }),
        axisLabel: { color: t.text, fontSize: 10.5, width: 112, overflow: "truncate" },
        splitLine: { show: false }
      }),
      series: [{
        type: "bar",
        data: rows.map(function (m) {
          return {
            name: shortMuseumName(m.name), value: m.preciousShare, precious: m.precious, total: m.collectionTotal,
            itemStyle: { color: m.preciousShare === max ? t.emphasis : t.series, borderRadius: [0, 4, 4, 0] }
          };
        }),
        barMaxWidth: 16,
        label: { show: true, position: "right", color: t.muted, fontSize: 10, formatter: function (p) { return p.value.toFixed(1) + "%"; } }
      }]
    };
  }

  function m4ScatterOption(museums) {
    var t = theme();
    var rows = museums.filter(function (m) { return m.deep && m.collectionTotal && m.preciousShare != null; });
    return {
      backgroundColor: "transparent",
      grid: { left: 58, right: 54, top: 22, bottom: 48 },
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) {
          var d = p.data;
          return '<div style="font-weight:700;color:' + t.strong + '">' + esc(d.name) + "</div>" +
            '<div style="margin-top:3px"><b>' + d.share.toFixed(2) + '%</b> <span style="color:' + t.muted + ';font-size:11px">珍贵文物占比</span></div>' +
            '<div><b>' + fmt(d.total, 0) + '</b> <span style="color:' + t.muted + ';font-size:11px">藏品总量</span></div>' +
            '<div style="color:' + t.muted + ';font-size:11px">珍贵 ' + fmt(d.precious, 0) + " · 参观 " + fmt(d.visitors, 1) + " 万</div>";
        }
      },
      xAxis: axis(t, {
        type: "log", min: 5000, max: 3000000, name: "藏品总量（对数）",
        nameLocation: "middle", nameGap: 28, nameTextStyle: { color: t.muted, fontSize: 10 },
        axisLabel: { formatter: function (v) { return v >= 1e4 ? fmt(v / 1e4, v / 1e4 >= 100 ? 0 : 1) + "万" : fmt(v, 0); } }
      }),
      yAxis: axis(t, {
        type: "value", min: 0, max: 85, name: "珍贵文物占比（%）",
        nameLocation: "middle", nameGap: 38, nameTextStyle: { color: t.muted, fontSize: 10 },
        axisLabel: { formatter: "{value}%" }
      }),
      series: [{
        type: "scatter",
        data: rows.map(function (m) {
          return {
            name: shortMuseumName(m.name), value: [m.collectionTotal, m.preciousShare],
            total: m.collectionTotal, share: m.preciousShare, precious: m.precious,
            visitors: m.visitors, id: m.id
          };
        }),
        symbolSize: function (v, p) { return Math.min(28, 8 + Math.sqrt(p.data.visitors || 0) * 0.45); },
        itemStyle: { color: t.series, borderColor: t.ring, borderWidth: 1.5, opacity: 0.9 },
        emphasis: { itemStyle: { color: t.emphasis, borderWidth: 2 }, scale: 1.3 },
        label: {
          show: true, position: "right", color: t.text, fontSize: 10,
          formatter: function (p) { return p.data.name; }
        },
        labelLayout: { hideOverlap: true }
      }]
    };
  }

  function m4MatrixOption(museums) {
    var t = theme();
    var rows = museums.filter(function (m) { return m.deep; })
      .sort(function (a, b) { return (b.collectionTotal || 0) - (a.collectionTotal || 0); });
    var groups = CATEGORY_GROUPS.map(function (g) { return g.name; }).concat(["其他"]);
    var data = [];
    rows.forEach(function (m, yi) {
      var have = groupCategories(m);
      groups.forEach(function (g, xi) {
        var present = have.has(g);
        data.push({
          value: [xi, yi, present ? 1 : 0], present: present,
          museum: shortMuseumName(m.name), group: g, id: m.id,
          itemStyle: { color: present ? t.series : t.surface2, borderColor: t.surface, borderWidth: 2 }
        });
      });
    });
    return {
      backgroundColor: "transparent",
      grid: { left: 128, right: 16, top: 58, bottom: 20 },
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) {
          var d = p.data;
          return '<div style="font-weight:700;color:' + t.strong + '">' + esc(d.museum) + "</div>" +
            '<div style="margin-top:3px">' + esc(d.group) + "：" + (d.present ? "<b>有</b>（仅表示有无，无数量）" : "未列") + "</div>";
        }
      },
      xAxis: axis(t, {
        type: "category", data: groups, position: "top",
        axisLabel: { color: t.text, fontSize: 9.5, interval: 0, rotate: 22 },
        splitLine: { show: false }
      }),
      yAxis: axis(t, {
        type: "category", inverse: true, data: rows.map(function (m) { return shortMuseumName(m.name); }),
        axisLabel: { color: t.text, fontSize: 10, width: 120, overflow: "truncate" },
        splitLine: { show: false }
      }),
      series: [{
        type: "heatmap",
        data: data,
        label: { show: false },
        emphasis: { itemStyle: { borderColor: t.emphasis, borderWidth: 2 } }
      }]
    };
  }

  /* ---------- M4 category coverage count ---------- */
  function m4CategoryCountOption(museums) {
    var t = theme();
    var deep = museums.filter(function (m) { return m.deep; });
    var groups = CATEGORY_GROUPS.map(function (g) { return g.name; }).concat(["其他"]);
    var rows = groups.map(function (g) {
      var n = deep.filter(function (m) { return groupCategories(m).has(g); }).length;
      return { name: g, value: n };
    }).filter(function (r) { return r.value > 0; })
      .sort(function (a, b) { return a.value - b.value; });
    return {
      backgroundColor: "transparent",
      grid: { left: 76, right: 44, top: 8, bottom: 8 },
      tooltip: {
        trigger: "item", backgroundColor: t.surface, borderColor: t.grid,
        textStyle: { color: t.text, fontSize: 12 },
        formatter: function (p) { return esc(p.name) + "：<b>" + p.value + " / " + deep.length + "</b> 家"; }
      },
      xAxis: axis(t, { type: "value", axisLabel: { show: false }, splitLine: { show: false } }),
      yAxis: axis(t, {
        type: "category", data: rows.map(function (r) { return r.name; }),
        axisLabel: { color: t.text, fontSize: 11 }, splitLine: { show: false }
      }),
      series: [{
        type: "bar",
        data: rows.map(function (r) {
          return { name: r.name, value: r.value, itemStyle: { color: t.series, borderRadius: [0, 4, 4, 0] } };
        }),
        barMaxWidth: 18,
        label: { show: true, position: "right", color: t.muted, fontSize: 10, formatter: function (p) { return p.value + " 家"; } }
      }]
    };
  }

  /* ---------- init ---------- */
  /* ---------- guided tour & PNG export ---------- */
  var TOUR = [
    { url: "index.html", title: "总览：三句话看懂" },
    { url: "m1.html", title: "M1 空间格局：筛选与地图联动" },
    { url: "m2.html?city=" + encodeURIComponent("西安"), title: "M2 区域关联：打开西安城市抽屉" },
    { url: "m3.html", title: "M3 省际协同：拖动权重滑块" },
    { url: "m4.html", title: "M4 馆藏与服务：对比三家馆藏" },
    { url: "museum.html?id=T019", title: "详情：同城对标" }
  ];

  function getTourStep() {
    try { var v = localStorage.getItem("yr-tour"); return v === null ? null : parseInt(v, 10); } catch (e) { return null; }
  }
  function setTourStep(v) {
    try { if (v === null) localStorage.removeItem("yr-tour"); else localStorage.setItem("yr-tour", String(v)); } catch (e) {}
  }
  function removeTourBar() {
    var b = document.querySelector(".tour-bar");
    if (b) b.remove();
    document.body.classList.remove("tour-on");
  }

  function showTourBar(step) {
    removeTourBar();
    var item = TOUR[step];
    if (!item) return;
    document.body.classList.add("tour-on");
    var bar = document.createElement("div");
    bar.className = "tour-bar";
    var stepEl = document.createElement("span");
    stepEl.className = "tour-step";
    stepEl.textContent = "演示 " + (step + 1) + " / " + TOUR.length;
    var title = document.createElement("b");
    title.textContent = item.title;
    var next = document.createElement("button");
    next.type = "button";
    next.className = "tour-next";
    next.textContent = step >= TOUR.length - 1 ? "结束演示" : "下一步 →";
    next.addEventListener("click", function () {
      if (step >= TOUR.length - 1) { setTourStep(null); removeTourBar(); return; }
      setTourStep(step + 1);
      location.href = TOUR[step + 1].url;
    });
    var exit = document.createElement("button");
    exit.type = "button";
    exit.className = "tour-exit";
    exit.textContent = "退出";
    exit.addEventListener("click", function () { setTourStep(null); removeTourBar(); });
    bar.appendChild(stepEl); bar.appendChild(title); bar.appendChild(next); bar.appendChild(exit);
    document.body.appendChild(bar);
  }

  function initTour() {
    var topbar = document.querySelector(".topbar");
    if (!topbar) return;
    try {
      var tp = new URLSearchParams(location.search).get("tour");
      if (tp !== null && tp !== "") setTourStep(parseInt(tp, 10) || 0);
    } catch (e) {}
    if (!document.querySelector(".tour-btn")) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tour-btn";
      btn.textContent = "演示模式";
      btn.title = "按 6 步演示平台";
      btn.addEventListener("click", function () {
        setTourStep(0); showTourBar(0);
        if (location.pathname.split("/").pop() !== "index.html") location.href = TOUR[0].url;
      });
      var themeBtn = document.getElementById("themeToggle");
      if (themeBtn) topbar.insertBefore(btn, themeBtn); else topbar.appendChild(btn);
    }
    var step = getTourStep();
    if (step !== null && TOUR[step]) showTourBar(step);
  }

  function initExportButtons() {
    document.querySelectorAll(".card").forEach(function (card) {
      if (card.querySelector(".export-btn")) return;
      var chartEl = card.querySelector(".chart");
      if (!chartEl) return;
      var head = card.querySelector(".card-head");
      if (!head) return;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "export-btn";
      btn.textContent = "PNG";
      btn.title = "导出当前图表为 PNG";
      btn.addEventListener("click", function () {
        var inst = echarts.getInstanceByDom(chartEl);
        if (!inst) return;
        var cs = getComputedStyle(document.documentElement);
        var bg = cs.getPropertyValue("--surface").trim() || "#ffffff";
        var url = inst.getDataURL({ type: "png", pixelRatio: 2, backgroundColor: bg });
        var h = head.querySelector("h2");
        var name = (h ? h.textContent : "chart").replace(/[\\/:*?"<>|\s]+/g, "_");
        var a = document.createElement("a");
        a.href = url; a.download = name + ".png";
        document.body.appendChild(a); a.click(); a.remove();
      });
      head.appendChild(btn);
    });
  }

  function showToast(msg) {
    var d = document.createElement("div");
    d.className = "toast";
    d.textContent = msg;
    document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, 1800);
  }

  function copyCurrentLink() {
    var text = location.href;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { showToast("已复制当前链接"); })
        .catch(function () { showToast("请手动复制地址栏链接"); });
    } else {
      showToast("请手动复制地址栏链接");
    }
  }

  function initFloatTools() {
    if (document.querySelector(".float-tools")) return;
    var wrap = document.createElement("div");
    wrap.className = "float-tools";
    var top = document.createElement("button");
    top.type = "button"; top.className = "to-top"; top.title = "回到顶部"; top.textContent = "↑";
    top.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });
    var copy = document.createElement("button");
    copy.type = "button"; copy.title = "复制当前链接"; copy.textContent = "复制";
    copy.addEventListener("click", copyCurrentLink);
    var print = document.createElement("button");
    print.type = "button"; print.title = "打印当前页"; print.textContent = "打印";
    print.addEventListener("click", function () { window.print(); });
    wrap.appendChild(top); wrap.appendChild(copy); wrap.appendChild(print);
    document.body.appendChild(wrap);

    var prog = document.createElement("div");
    prog.className = "scroll-progress";
    document.body.appendChild(prog);
    function onScroll() {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      var p = h > 0 ? window.scrollY / h : 0;
      prog.style.transform = "scaleX(" + Math.min(1, Math.max(0, p)) + ")";
      top.classList.toggle("show", window.scrollY > 320);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  function initGlobalSearch() {
    var topbar = document.querySelector(".topbar");
    if (!topbar || document.querySelector(".gsearch")) return;
    var wrap = document.createElement("div");
    wrap.className = "gsearch";
    var input = document.createElement("input");
    input.type = "search";
    input.placeholder = "搜索博物馆…";
    input.setAttribute("aria-label", "搜索博物馆");
    var box = document.createElement("div");
    box.className = "gsearch-results";
    box.hidden = true;
    wrap.appendChild(input);
    wrap.appendChild(box);
    var tourBtn = topbar.querySelector(".tour-btn");
    var themeBtn = document.getElementById("themeToggle");
    if (tourBtn) topbar.insertBefore(wrap, tourBtn);
    else if (themeBtn) topbar.insertBefore(wrap, themeBtn);
    else topbar.appendChild(wrap);

    function close() { box.hidden = true; box.innerHTML = ""; }
    function currentBack() {
      var file = location.pathname.split("/").pop() || "index.html";
      if (file === "index.html") return "index";
      if (file === "m2.html") return "m2";
      if (file === "m3.html") return "m3";
      if (file === "m4.html") return "m4";
      if (file === "data.html") return "data";
      if (file === "m1.html") return location.search.replace(/^\?/, "");
      return "";
    }
    function render() {
      var q = input.value.trim().toLowerCase();
      if (!q) { close(); return; }
      var hits = (window.MUSEUMS || []).filter(function (m) {
        return (m.name + " " + m.city + " " + m.province + " " + m.type).toLowerCase().indexOf(q) >= 0;
      }).slice(0, 8);
      if (!hits.length) {
        box.innerHTML = '<div class="gempty">未找到，去 <a href="m1.html?q=' + encodeURIComponent(q) + '">M1 搜索</a></div>';
        box.hidden = false;
        return;
      }
      box.innerHTML = hits.map(function (m) {
        return '<a class="gresult" href="' + museumUrl(m.id, currentBack()) + '"><b>' + esc(shortMuseumName(m.name)) +
          "</b><span>" + esc(m.province) + " · " + esc(m.city) + " · " + esc(m.level) + "</span></a>";
      }).join("") + '<a class="gall" href="m1.html?q=' + encodeURIComponent(q) + '">查看全部结果 →</a>';
      box.hidden = false;
    }
    input.addEventListener("input", render);
    input.addEventListener("focus", render);
    input.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { input.blur(); close(); }
      if (e.key === "Enter") {
        var first = box.querySelector(".gresult");
        if (first) location.href = first.getAttribute("href");
      }
    });
    document.addEventListener("click", function (e) { if (!wrap.contains(e.target)) close(); });
  }

  function init() {
    var page = document.body.getAttribute("data-page");
    document.querySelectorAll(".nav a[data-nav]").forEach(function (a) {
      if (a.getAttribute("data-nav") === page) a.classList.add("active");
    });
    var btn = document.getElementById("themeToggle");
    if (btn) btn.addEventListener("click", toggleTheme);
    initTour();
    initExportButtons();
    initGlobalSearch();
    initFloatTools();
    window.addEventListener("resize", function () {
      charts.forEach(function (c) { try { c.resize(); } catch (e) {} });
    });
  }

  initTheme();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.APP = {
    BASIN: BASIN, BASIN_SHORT: BASIN_SHORT, LEVEL_LABEL: LEVEL_LABEL,
    esc: esc, fmt: fmt, fmtWan: fmtWan, pct: pct, byId: byId, provinceList: provinceList,
    typeList: typeList, museumUrl: museumUrl, currentQuery: currentQuery,
    theme: theme, setChart: setChart, mapOption: mapOption, provinceBarOption: provinceBarOption,
    cityBarOption: cityBarOption, topMuseumsOption: topMuseumsOption, decadeOption: decadeOption, typeBarOption: typeBarOption,
    cityTopOption: cityTopOption, provinceTypeOption: provinceTypeOption,
    normCity: normCity, median: median, pearson: pearson, aggregateCities: aggregateCities,
    m2ScatterOption: m2ScatterOption, m2MismatchOption: m2MismatchOption,
    m2SupplyOption: m2SupplyOption, m2TourismOption: m2TourismOption,
    provinceAggregates: provinceAggregates, synergyPairs: synergyPairs,
    m3HeatmapOption: m3HeatmapOption, m3ScatterOption: m3ScatterOption,
    m3SynergyOption: m3SynergyOption, m3NetworkOption: m3NetworkOption, m3RankOption: m3RankOption,
    shortMuseumName: shortMuseumName, groupCategories: groupCategories,
    m4CollectionOption: m4CollectionOption, m4ShareOption: m4ShareOption,
    m4ScatterOption: m4ScatterOption, m4MatrixOption: m4MatrixOption,
    m4CategoryCountOption: m4CategoryCountOption
  };
})();
