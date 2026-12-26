"use strict";
(() => {
  const one = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const header = one("header"), menu = one("#toggle"), dialog = one("#start");
  function expand(value) {
    header.classList.toggle("open", value);
    menu.setAttribute("aria-expanded", String(value));
    menu.querySelector("use").setAttribute("href", value ? "#x" : "#menu");
  }
  menu.addEventListener("click", () => expand(!header.classList.contains("open")));
  document.addEventListener("click", e => {
    if (!menu.contains(e.target)) expand(false);
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") expand(false);
  });
  all("[data-start]").forEach(b => b.onclick = () => dialog.showModal());
  dialog.querySelectorAll("a, [data-close]").forEach(b => b.onclick = () => dialog.close());
  dialog.onclick = e => {
    const box = dialog.getBoundingClientRect();
    if (e.target === dialog && (e.clientX < box.left || e.clientX > box.right ||
        e.clientY < box.top || e.clientY > box.bottom)) dialog.close();
  };
  let timer;
  async function copy(value, notice, button) {
    clearTimeout(timer);
    all(".notice").forEach(box => box.replaceChildren());
    const container = dialog.open ? dialog : document.body;
    const message = container.querySelector(":scope > .notice");
    let ok = false;
    try {
      await navigator.clipboard.writeText(value);
      ok = true;
    } catch {
      const field = document.createElement("input");
      field.readOnly = true;
      field.value = value;
      field.style.cssText = "position:fixed;top:0;opacity:0";
      container.append(field);
      field.select();
      try { ok = document.execCommand("copy"); } catch {}
      field.remove();
      button.focus({preventScroll:true});
      if (!ok) {
        field.removeAttribute("style");
        message.append("Скопируй вручную", field);
        field.select();
      }
    }
    if (ok) message.textContent = notice;
    timer = setTimeout(() => message.replaceChildren(), ok ? 2200 : 16000);
  }
  dialog.onclose = () => one("#start .notice").replaceChildren();
  all("[data-copy]").forEach(b => b.onclick = () => copy(b.dataset.copy,
    b.dataset.copy.startsWith("/") ? "Команда скопирована" : "Адрес скопирован", b));
  all(".anchor").forEach(a => a.onclick = e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    copy(a.href, "Ссылка на раздел скопирована", a);
  });
  const input = one("#find"), clear = one("#clear"), results = one("#results");
  const normalize = s => s.toLowerCase().replace(/ё/g,"е").replace(/\s+/g," ").trim();
  const matches = text => normalize(input.value).split(" ").every(part => text.includes(part));
  const number = new Intl.NumberFormat("ru-RU", {maximumFractionDigits:2});
  const plural = new Intl.PluralRules("ru-RU");
  const currency = n => ({one:"лира", few:"лиры", other:"лиры", many:"лир"})[plural.select(n)];
  const display = (count, total) => {
    one(".empty").hidden = count > 0;
    clear.hidden = input.value.length === 0;
    results.textContent = "Показано " + count + " из " + total;
  };
  if (one(".jobs")) {
    const table = one(".jobs"), body = table.tBodies[0];
    const rows = [...body.rows].map(tr => ({
      tr, data:tr.dataset,
      index:normalize(tr.querySelector("th").textContent + " " + tr.querySelector(".task").textContent),
      count:tr.querySelector(".count strong"), cash:tr.querySelector(".cash")
    }));
    const field = one("#level"), family = one("#family"), access = one("#access");
    const sort = one("#sort"), plus = one("#plus"), minus = one("#minus");
    let level = 1, sorted = false;
    function update() {
      let count = 0;
      for (const row of rows) {
        const {tr, data, cash} = row;
        tr.hidden = !!((family.value && data.kind !== family.value) ||
          (access.value && data.access !== access.value) || !matches(row.index));
        if (!tr.hidden) count++;
        row.count.textContent = number.format(data.target * level ** data.power);
        if (cash) {
          row.amount = Math.round(Number(data.cash) * 100) * level ** data.exp / 100;
          cash.textContent = number.format(row.amount);
          cash.nextElementSibling.textContent = currency(row.amount);
        } else row.amount = data.kind === "Оборона" ? 1000 : 0;
      }
      const order = sorted ? [...rows].sort((a,b) => b.amount - a.amount) : rows;
      order.forEach((row,i) => {
        if (body.rows[i] !== row.tr) body.insertBefore(row.tr, body.rows[i]);
      });
      minus.disabled = level <= 1;
      plus.disabled = level >= Number(field.max);
      sort.setAttribute("aria-pressed", String(sorted));
      table.hidden = count === 0;
      display(count, rows.length);
    }
    function setLevel(value) {
      level = Math.min(Number(field.max), Math.max(1, Math.trunc(value) || 1));
      field.value = String(level);
      update();
    }
    minus.onclick = () => setLevel(level - 1);
    plus.onclick = () => setLevel(level + 1);
    field.oninput = () => {
      if (field.value && field.validity.valid) {
        level = field.valueAsNumber;
        update();
      }
    };
    field.onchange = () => setLevel(field.valueAsNumber);
    sort.title = "Для артиллериста учитывается награда за точное попадание в срок";
    sort.onclick = () => { sorted = !sorted; update(); };
    input.oninput = family.onchange = access.onchange = update;
    clear.onclick = () => { input.value = ""; update(); input.focus(); };
    one("#reset").onclick = () => {
      family.value = access.value = "";
      sorted = false;
      clear.click();
    };
    setLevel(field.valueAsNumber);
  } else {
    const distance = one("#km"), rate = one("#rate"), sum = one("#sum");
    function estimate() {
      if (!distance.value || !rate.value || !rate.validity.valid || !distance.validity.valid) {
        sum.value = "Укажи от 1 до 4 096 блоков и тариф от 0 до 100 000 лир";
        return;
      }
      const amount = Math.ceil(distance.valueAsNumber * Math.round(rate.valueAsNumber * 100) / 10000);
      sum.value = number.format(amount) + " " + currency(amount);
    }
    distance.oninput = rate.oninput = estimate;
    estimate();
    const topics = all(".topic"), groups = all(".set"), links = all(".sect");
    const texts = topics.map(t => normalize([t.dataset.index,t.textContent,
      t.closest(".set").querySelector("h2").textContent].join(" ")));
    let previous = null;
    function highlight() {
      const visible = groups.filter(s => !s.hidden);
      const current = visible.filter(s => s.getBoundingClientRect().top <= header.offsetHeight + 70).pop() || visible[0];
      links.forEach(a => {
        if (current && a.hash === "#" + current.id) a.setAttribute("aria-current","location");
        else a.removeAttribute("aria-current");
      });
    }
    function search() {
      const searching = !!normalize(input.value);
      if (searching && !previous) previous = topics.map(t => t.open);
      topics.forEach((t,i) => t.hidden = !matches(texts[i]));
      groups.forEach(g => g.hidden = !g.querySelector(".topic:not([hidden])"));
      const count = topics.filter(t => !t.hidden).length;
      topics.forEach((t,i) => {
        if (searching) t.open = !t.hidden && count <= 4;
        else if (previous) t.open = previous[i];
      });
      if (!searching) previous = null;
      display(count, topics.length);
      highlight();
    }
    function reveal(hash) {
      const el = document.getElementById(hash.slice(1));
      if (!el || !el.matches(".topic, .set, #top")) return;
      if (input.value) { input.value = ""; search(); }
      if (el.matches(".topic")) el.open = true;
      if (el.matches(".set") && !el.querySelector("[open]")) el.querySelector(".topic").open = true;
      requestAnimationFrame(() => { el.scrollIntoView({behavior:"instant"}); highlight(); });
    }
    input.oninput = search;
    clear.onclick = one("#reset").onclick = () => { input.value = ""; search(); input.focus(); };
    window.addEventListener("hashchange", () => reveal(location.hash));
    window.addEventListener("scroll", highlight, {passive:true});
    window.addEventListener("resize", highlight);
    all('a[href^="#"]:not(.anchor)').forEach(a => a.addEventListener("click", () => {
      if (a.hash === location.hash) reveal(a.hash);
    }));
    search();
    if (location.hash) {
      reveal(location.hash);
      document.fonts.ready.then(() => reveal(location.hash));
    }
  }
  document.documentElement.classList.add("enhanced");
})();
