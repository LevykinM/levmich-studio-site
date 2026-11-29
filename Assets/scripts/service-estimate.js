(() => {
  const calculator = document.querySelector('[data-estimate]');
  const fields = calculator.querySelector('[data-estimate-fields]');
  const summary = calculator.querySelector('[data-estimate-scope]');
  const note = calculator.querySelector('[data-estimate-note]');
  const output = calculator.querySelector('[data-estimate-price]');
  const order = calculator.querySelector('[data-estimate-order]');
  const orderUrl = new URL(order.href);
  const english = document.documentElement.lang === 'en';
  const local = (ru, en) => english ? en : ru;
  const desktopSelect = window.matchMedia('(orientation: landscape) and (hover: hover) and (pointer: fine)');
  const forcedColors = window.matchMedia('(forced-colors: active)');
  let dismissSelect;
  const number = new Intl.NumberFormat(english ? 'en' : 'ru');
  const formatAmount = value => number.format(value * 1000).replace(/\u00a0/g, '\u202f');
  const range = ([min, max]) => `${formatAmount(min)}–${formatAmount(max)} ₽`;
  const unknown = local('После короткого брифа', 'After a short brief');
  const none = [local('Не нужны', 'Not needed'), 0, 0];
  const unknownVolume = local('Уточним в брифе', 'To be confirmed');

  const standardFields = {
    branding: {
      base: [25, 35], note: local('Включены логотип, фирменный стиль и гайдлайн. Печать оплачивается отдельно.', 'Includes the logo, visual identity and guidelines. Printing is priced separately.'),
      options: [
        [local('Носители фирменного стиля', 'Brand materials'), [[local('Базовый стиль', 'Basic identity'), 0, 0], [local('Два носителя', 'Two materials'), 10, 16], [local('Четыре носителя', 'Four materials'), 20, 32], [local('Упаковка или сложные носители', 'Packaging or other complex materials'), null, null]]],
        [local('Шаблоны для соцсетей', 'Social templates'), [none, [local('Три шаблона', 'Three templates'), 7, 12]]],
      ],
    },
    app: {
      base: [41, 52], note: local('Включены сценарии, макеты в Figma, прототип и UI‑кит. Разработка оценивается отдельно.', 'Includes user flows, Figma layouts, a prototype and a UI kit. Development is priced separately.'),
      screens: local('Количество уникальных экранов', 'Number of distinct screens'),
      options: [
        [local('UI‑кит', 'UI kit'), [[local('Базовый', 'Basic'), 0, 0], [local('Расширенный с документацией', 'Extended with documentation'), 12, 20]]],
      ],
    },
    bot: {
      base: [10, 15], note: local('Включены меню, сбор заявки, уведомление и запуск. Хостинг и подписки оцениваются отдельно.', 'Includes a menu, inquiry collection, notifications and launch. Hosting and subscriptions are priced separately.'),
      options: [
        [local('Сколько сценариев нужно?', 'Number of flows'), [[local('Один сценарий', 'One flow'), 0, 0], [local('2–3 сценария', '2–3 flows'), 8, 13], [local('4–5 сценариев', '4–5 flows'), 16, 26], [local('Оплата, несколько платформ или 6+ сценариев', 'Payments, multiple platforms or 6+ flows'), null, null]]],
        [local('Куда сохранять заявки?', 'Where should inquiries be saved?'), [[local('Достаточно уведомлений', 'Notifications only'), 0, 0], [local('Также в Google Таблицы', 'Also in Google Sheets'), 4, 8], [local('Также в CRM', 'Also in a CRM'), 12, 22]]],
      ],
    },
  };

  const volumeUnits = {
    section: { ru: ['блок', 'блока', 'блоков'], en: ['section', 'sections'] },
    page: { ru: ['страница', 'страницы', 'страниц'], en: ['page', 'pages'] },
    screen: { ru: ['экран', 'экрана', 'экранов'], en: ['screen', 'screens'] },
  };
  const plural = new Intl.PluralRules('ru');
  function labelVolume(quantity, unit) {
    if (quantity === null) return unknownVolume;
    const forms = volumeUnits[unit];
    if (english) return `${number.format(quantity)} ${forms.en[quantity === 1 ? 0 : 1]}`;
    const index = { one: 0, few: 1, many: 2 }[plural.select(quantity)] ?? 2;
    return `${number.format(quantity)} ${forms.ru[index]}`;
  }

  function readQuantity(input) {
    const text = input.value.trim();
    const quantity = /^\d+$/.test(text) ? Number(text) : NaN;
    return Number.isSafeInteger(quantity) && quantity > 0 ? quantity : null;
  }

  function appendField(id, title, input, control = input) {
    const field = document.createElement('div');
    const label = document.createElement('label');
    label.htmlFor = id;
    label.textContent = title;
    input.id = id;
    input.className = 'estimate-field';
    field.append(label, control);
    fields.append(field);
    return label;
  }

  function appendQuantity(id, title, initial) {
    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'numeric';
    input.value = initial;
    appendField(id, title, input);
    return input;
  }

  function appendSelect(id, title, choices) {
    const control = document.createElement('span');
    control.className = 'estimate-select';
    const select = document.createElement('select');
    select.replaceChildren(...choices.map(([label], index) => new Option(label, index)));
    control.append(select);
    const label = appendField(id, title, select, control);
    enhanceSelect(control, select, label);
    return () => choices[select.selectedIndex];
  }

  function enhanceSelect(control, select, label) {
    const trigger = document.createElement('button');
    const value = document.createElement('span');
    const popup = document.createElement('div');
    const list = document.createElement('div');
    label.id = `${select.id}-label`;
    trigger.id = `${select.id}-trigger`;
    trigger.type = 'button';
    trigger.className = 'estimate-field estimate-select__trigger';
    trigger.setAttribute('role', 'combobox');
    trigger.setAttribute('aria-expanded', 'false');
    value.id = `${select.id}-value`;
    trigger.setAttribute('aria-labelledby', `${label.id} ${value.id}`);
    trigger.append(value);
    popup.className = 'estimate-select__popup';
    popup.setAttribute('aria-hidden', 'true');
    list.id = `${select.id}-list`;
    list.className = 'estimate-select__list';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-labelledby', label.id);
    trigger.setAttribute('aria-controls', list.id);
    popup.append(list);
    control.append(trigger, popup);

    const options = Array.from(select.options, (choice, index) => {
      const option = document.createElement('div');
      const text = document.createElement('span');
      option.id = `${list.id}-${index}`;
      option.className = 'estimate-select__option';
      option.setAttribute('role', 'option');
      text.textContent = choice.text;
      option.append(text);
      list.append(option);
      return option;
    });
    let active = -1;
    let leaveTimer;
    const isOpen = () => control.hasAttribute('data-open');

    function syncSelection() {
      value.textContent = select.options[select.selectedIndex].text;
      options.forEach((option, index) => {
        option.setAttribute('aria-selected', String(index === select.selectedIndex));
      });
    }

    function setActive(index) {
      options[active]?.classList.remove('is-active');
      active = index;
      const option = options[active];
      if (!option) {
        trigger.removeAttribute('aria-activedescendant');
        return;
      }
      option.classList.add('is-active');
      trigger.setAttribute('aria-activedescendant', option.id);
      if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
      const bottom = option.offsetTop + option.offsetHeight;
      if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
    }

    function close() {
      window.clearTimeout(leaveTimer);
      control.removeAttribute('data-open');
      popup.setAttribute('aria-hidden', 'true');
      trigger.setAttribute('aria-expanded', 'false');
      setActive(-1);
      if (dismissSelect === close) dismissSelect = undefined;
    }

    function open() {
      window.clearTimeout(leaveTimer);
      if (trigger.hidden || isOpen()) return;
      dismissSelect?.();
      dismissSelect = close;
      const bounds = control.getBoundingClientRect();
      const below = window.innerHeight - bounds.bottom - 20;
      const above = bounds.top - 20;
      const placeAbove = list.scrollHeight > below && above > below;
      control.toggleAttribute('data-above', placeAbove);
      list.style.setProperty('--estimate-menu-space', `${Math.max(52, placeAbove ? above : below)}px`);
      control.setAttribute('data-open', '');
      popup.setAttribute('aria-hidden', 'false');
      trigger.setAttribute('aria-expanded', 'true');
    }

    function choose(index) {
      if (select.selectedIndex !== index) {
        select.selectedIndex = index;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      close();
      trigger.focus({ preventScroll: true });
    }

    function updateMode() {
      close();
      const enhanced = desktopSelect.matches && !forcedColors.matches;
      select.hidden = enhanced;
      trigger.hidden = popup.hidden = !enhanced;
      label.htmlFor = enhanced ? trigger.id : select.id;
    }

    control.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'touch') open();
    });
    control.addEventListener('pointerleave', () => {
      if (isOpen()) leaveTimer = window.setTimeout(close, 120);
    });
    trigger.addEventListener('click', open);
    trigger.addEventListener('blur', close);
    trigger.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (isOpen() && active >= 0) choose(active);
        else {
          open();
          setActive(select.selectedIndex);
        }
        return;
      }
      const moves = { ArrowDown: 1, ArrowUp: -1, Home: 0, End: options.length - 1 };
      if (!Object.hasOwn(moves, event.key)) return;
      event.preventDefault();
      open();
      const current = active < 0 ? select.selectedIndex : active;
      const next = event.key.startsWith('Arrow') ? current + moves[event.key] : moves[event.key];
      setActive(Math.max(0, Math.min(options.length - 1, next)));
    });
    list.addEventListener('mousedown', event => event.preventDefault());
    options.forEach((option, index) => option.addEventListener('click', () => choose(index)));
    document.addEventListener('pointerdown', event => {
      if (isOpen() && !control.contains(event.target) && event.target !== label) close();
    });
    select.addEventListener('change', syncSelection);
    desktopSelect.addEventListener('change', updateMode);
    forcedColors.addEventListener('change', updateMode);
    syncSelection();
    updateMode();
  }

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !dismissSelect) return;
    event.preventDefault();
    dismissSelect();
  });
  window.addEventListener('blur', () => dismissSelect?.());
  window.addEventListener('resize', () => dismissSelect?.(), { passive: true });

  function fillResult(lines, price, message) {
    output.textContent = price;
    note.textContent = message;
    summary.replaceChildren(...lines.map(([label, value]) => {
      const group = document.createElement('div');
      const name = document.createElement('dt');
      const content = document.createElement('dd');
      name.textContent = label;
      content.textContent = value;
      group.append(name, content);
      return group;
    }));
    const url = new URL(orderUrl);
    const details = lines.map(([label, value]) => `${label} — ${value}`).concat(price);
    url.searchParams.set('estimate', details.join('\n'));
    order.href = url.href;
  }

  function websiteCalculator() {
    const landing = local('Лендинг', 'Landing page');
    const multipage = local('Многостраничный', 'Multi-page site');
    const typeLabel = local('Тип сайта', 'Website type');
    const volumeLabel = local('Сколько блоков делаем?', 'How many sections do you need?');
    fields.innerHTML = `<fieldset><legend>${local('Какой сайт проектируем?', 'What are we designing?')}</legend>
      <div class="estimate-options">
        <label><input type="radio" name="estimate-type" value="landing" checked><span>${landing}</span></label>
        <label><input type="radio" name="estimate-type" value="multipage"><span>${multipage}</span></label>
      </div></fieldset>`;
    const volume = appendQuantity('estimate-volume', volumeLabel, '8');
    const quantities = { landing: '8', multipage: '3' };
    let type = 'landing';
    const description = local('В стоимость входят: прототип, дизайн в Figma и макеты для телефона и компьютера. Точную цену назову после короткого брифа.', 'Includes a prototype, Figma design and desktop and mobile layouts. I’ll confirm the price after a short brief.');

    function render() {
      const isLanding = type === 'landing';
      const quantity = readQuantity(volume);
      const scopeLabel = isLanding ? local('Количество блоков', 'Number of sections') : local('Количество страниц', 'Number of pages');
      const scopeValue = labelVolume(quantity, isLanding ? 'section' : 'page');
      let price = unknown;
      if (quantity !== null && isLanding && quantity <= 12) price = range(quantity <= 7 ? [23, 30] : [29, 40]);
      if (quantity !== null && !isLanding && quantity <= 8) price = range([23 + 8 * (quantity - 1), 30 + 11 * (quantity - 1)]);
      fillResult([[typeLabel, isLanding ? landing : multipage], [scopeLabel, scopeValue]], price, description);
    }

    fields.querySelector('fieldset').addEventListener('change', event => {
      quantities[type] = volume.value;
      type = event.target.value;
      volume.value = quantities[type];
      fields.querySelector('label[for="estimate-volume"]').textContent = type === 'landing' ? volumeLabel : local('Сколько уникальных страниц?', 'How many distinct pages?');
      render();
    });
    volume.addEventListener('input', render);
    render();
  }

  function vibeCalculator() {
    const blocksLabel = local('Блоков на странице', 'Sections per page');
    const pagesLabel = local('Количество страниц', 'Number of pages');
    const destinationLabel = local('Куда будут приходить заявки?', 'Where should inquiries go?');
    const blocks = appendQuantity('estimate-blocks', blocksLabel, '4');
    const pages = appendQuantity('estimate-pages', pagesLabel, '1');
    const destination = appendSelect('estimate-destination', destinationLabel, [
      [local('На email', 'Email'), 0, 0],
      [local('На email и в Telegram', 'Email and Telegram'), 2, 4],
      [local('В CRM или другую систему', 'CRM or another system'), null, null],
    ]);
    const description = local('Включены адаптивные страницы, форма и публикация. Домен и платные сервисы оплачиваются отдельно.', 'Includes responsive pages, an inquiry form and launch. Domain and paid services are billed separately.');

    function render() {
      const blockCount = readQuantity(blocks);
      const pageCount = readQuantity(pages);
      const [delivery, minDelivery, maxDelivery] = destination();
      let price = unknown;
      if (blockCount !== null && blockCount <= 10 && pageCount !== null && minDelivery !== null) {
        const [minPage, maxPage] = blockCount <= 4 ? [5, 8] : blockCount <= 7 ? [8, 13] : [12, 19];
        const min = minPage * pageCount + minDelivery;
        const max = maxPage * pageCount + maxDelivery;
        if (Number.isSafeInteger(max * 1000)) price = range([min, max]);
      }
      fillResult([
        [blocksLabel, labelVolume(blockCount, 'section')],
        [pagesLabel, labelVolume(pageCount, 'page')],
        [destinationLabel, delivery],
      ], price, description);
    }

    [blocks, pages].forEach(input => {
      input.enterKeyHint = 'done';
      input.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || event.isComposing) return;
        event.preventDefault();
        render();
      });
    });
    fields.addEventListener('change', render);
    render();
  }

  function standardCalculator(service) {
    const screens = service.screens ? appendQuantity('estimate-screens', service.screens, '5') : null;
    const options = service.options.map(([title, choices], index) => [
      title,
      appendSelect(`estimate-option-${index + 1}`, title, choices),
    ]);

    function render() {
      const chosen = options.map(([title, select]) => [title, select()]);
      if (screens) {
        const count = readQuantity(screens);
        const extra = count === null || count > 20 ? null : Math.max(0, count - 5);
        const costs = extra === null ? [null, null] : [extra * 5, extra * 7];
        chosen.unshift([service.screens, [labelVolume(count, 'screen'), ...costs]]);
      }
      const sums = chosen.reduce(([min, max], [, [, low, high]]) => [min + low, max + high], service.base);
      const needsBrief = chosen.some(([, [, low]]) => low === null);
      fillResult(chosen.map(([label, [value]]) => [label, value]), needsBrief ? unknown : range(sums), service.note);
    }

    screens?.addEventListener('input', render);
    fields.addEventListener('change', render);
    render();
  }

  const service = calculator.dataset.estimate;
  if (service === 'website') websiteCalculator();
  else if (service === 'vibe-site') vibeCalculator();
  else standardCalculator(standardFields[service]);
})();
