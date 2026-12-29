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
  const search = one("#find"), clear = one("#clear"), results = one("#results");
  const jump = one("#jump"), empty = one("#no-results"), finder = one(".finder");
  const norm = s => s.toLowerCase().replace(/ё/g,"е").replace(/\s+/g," ").trim();
  const sections = all(".catalog").map((el,i) => {
    const link = one('.sect[href="#' + el.id + '"]');
    const title = el.querySelector("h2").textContent;
    const items = [...el.querySelectorAll("li")].map(li => {
      const command = li.querySelector("code").textContent;
      const aliases = (li.dataset.tags || "").split(" ").filter(t => t.startsWith("/"));
      return { li, commands:[command, ...aliases].map(norm),
        text:norm([title,command,li.lastElementChild.textContent,li.dataset.tags].join(" ")) };
    });
    return {el,link,items,title,opt:jump.options[i+1],count:link.querySelector("small")};
  });
  const total = sections.reduce((n,sec) => n + sec.items.length,0);
  let frame = 0;
  function highlighter() {
    frame = 0;
    const y = finder.getBoundingClientRect().bottom + 34;
    let active;
    for (const section of sections) {
      if (section.el.hidden) continue;
      if (!active || section.el.getBoundingClientRect().top <= y) active = section;
    }
    for (const section of sections) {
      if (section === active) section.link.setAttribute("aria-current","location");
      else section.link.removeAttribute("aria-current");
    }
  }
  function queue() { if (!frame) frame = requestAnimationFrame(highlighter); }
  function apply(scroll) {
    const q = norm(search.value);
    const words = q.split(" ");
    let hits = 0;
    for (const section of sections) {
      let n = 0;
      for (const item of section.items) {
        const show = q.startsWith("/") ? item.commands.some(c => c.startsWith(q))
          : words.every(w => item.text.includes(w));
        item.li.hidden = !show;
        if (show) n++;
      }
      section.el.hidden = section.link.hidden = section.opt.hidden = n === 0;
      section.opt.disabled = n === 0;
      section.count.textContent = String(n);
      section.opt.textContent = section.title + " · " + n;
      hits += n;
    }
    empty.hidden = hits > 0;
    jump.hidden = hits === 0;
    results.textContent = hits + " из " + total;
    clear.hidden = !search.value;
    one("#shortcut").hidden = !clear.hidden;
    if (scroll) {
      if (location.hash) history.replaceState(null,"",location.pathname + location.search);
      const offset = finder.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
      if (offset <= 2 && finder.parentElement.getBoundingClientRect().top < header.offsetHeight - 2)
        finder.parentElement.scrollIntoView({block:"start",behavior:"instant"});
    }
    queue();
  }
  function reset() {search.value = ""; apply(true); search.focus({preventScroll:true});}
  clear.onclick = one("#reset").onclick = reset;
  search.addEventListener("input",() => apply(true));
  jump.addEventListener("change",() => {
    const target = jump.value;
    jump.selectedIndex = 0;
    if (!target) return;
    if (location.hash === "#" + target) document.getElementById(target).scrollIntoView();
    else location.hash = target;
  });
  document.addEventListener("keydown",event => {
    if (dialog.open || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (event.key === "Escape" && event.target === search && search.value) {
      event.preventDefault(); reset();
    } else if (event.key === "/" && !event.target.matches("input,textarea,select,[contenteditable]")) {
      event.preventDefault(); expand(false); search.focus(); search.select();
    }
  });
  window.addEventListener("scroll",queue,{passive:true});
  window.addEventListener("resize",queue);
  window.addEventListener("hashchange",() => {
    const sec = sections.find(s => "#" + s.el.id === location.hash);
    if (sec && sec.el.hidden) {search.value = "";apply(false);sec.el.scrollIntoView();}
  });
  document.documentElement.classList.add("enhanced");
  apply(false);
  const target = sections.find(s => "#" + s.el.id === location.hash);
  if (target) document.fonts.ready.then(() => {
    if (location.hash === "#" + target.el.id) target.el.scrollIntoView({behavior:"instant"});
  });
})();
