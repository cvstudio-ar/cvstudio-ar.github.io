(() => {
  'use strict';

  const table = 'cvstudio_season_campaign';
  const switches = ['decoration_enabled', 'snow_enabled', 'offer_enabled'];
  const fields = ['title', 'price', 'description', 'starts_on', 'ends_on'];
  const canEdit = () => window.CVStudioAccess?.canModule('seguridad-marca');

  function render() {
    if (!canEdit()) return '';
    return `<section class="panel" aria-labelledby="season-admin-title">
      <div class="panel-head"><div>
        <h2 id="season-admin-title">Campañas y temporadas</h2>
        <p>Configurá la presentación navideña de la portada y la promoción de webs personalizadas.</p>
      </div></div>
      <form data-season-form>
        <fieldset data-season-fields disabled>
          <div class="form-grid">
            <label><input type="checkbox" name="decoration_enabled"> Temática navideña</label>
            <label><input type="checkbox" name="snow_enabled"> Nieve animada</label>
            <label><input type="checkbox" name="offer_enabled"> Oferta comercial</label>
            <label>Título <input name="title" required maxlength="90"></label>
            <label>Precio en ARS <input name="price" type="number" required min="1" max="999999999" step="1"></label>
            <label>Descripción <textarea name="description" required maxlength="220" rows="2"></textarea></label>
            <label>Fecha de inicio <input name="starts_on" type="date"></label>
            <label>Último día de la campaña <input name="ends_on" type="date"></label>
          </div>
          <p>Las fechas usan el horario de Argentina. Dejá el último día vacío si no hay vencimiento.</p>
          <button class="button primary" type="submit">Guardar campaña</button>
        </fieldset>
        <p data-season-status role="status">Consultando la configuración…</p>
        <button class="button secondary small" type="button" data-season-reload>Recargar configuración</button>
      </form>
    </section>`;
  }

  function bind(root) {
    const form = root.querySelector('[data-season-form]');
    const db = window.cvstudioSupabase;
    if (!form || !canEdit()) return;
    const fieldset = form.querySelector('[data-season-fields]');
    const status = form.querySelector('[data-season-status]');
    const reload = form.querySelector('[data-season-reload]');
    let version = null;
    let busy = false;

    function setBusy(value) {
      busy = value;
      fieldset.disabled = value || !version;
      reload.disabled = value;
    }

    function show(row) {
      version = row.updated_at;
      for (const key of switches) form.elements[key].checked = row[key];
      for (const key of fields) form.elements[key].value = row[key] ?? '';
    }

    async function load() {
      if (!db || busy) return;
      setBusy(true);
      status.textContent = 'Consultando la configuración…';
      try {
        const { data, error } = await db.from(table).select('*').eq('id', true).single();
        if (error || !data) throw new Error();
        show(data);
        status.textContent = 'Configuración publicada cargada.';
      } catch {
        status.textContent = 'No se pudo cargar la configuración. Volvé a intentar.';
      } finally {
        setBusy(false);
      }
    }

    reload.addEventListener('click', load);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!canEdit() || busy || !version || !form.reportValidity()) return;
      const values = {
        ...Object.fromEntries(switches.map(key => [key, form.elements[key].checked])),
        title: form.elements.title.value.trim(),
        price: form.elements.price.valueAsNumber,
        description: form.elements.description.value.trim(),
        starts_on: form.elements.starts_on.value || null,
        ends_on: form.elements.ends_on.value || null
      };
      if (!values.title || !values.description) {
        status.textContent = 'Completá el título y la descripción.';
        return;
      }
      if (values.starts_on && values.ends_on && values.starts_on > values.ends_on) {
        status.textContent = 'El último día debe ser igual o posterior a la fecha de inicio.';
        return;
      }
      setBusy(true);
      status.textContent = 'Guardando campaña…';
      try {
        const { data, error } = await db.from(table).update(values)
          .eq('id', true).eq('updated_at', version).select('*').maybeSingle();
        if (error) throw new Error();
        if (!data) {
          status.textContent = 'No se aplicó el cambio. Recargá la configuración para comprobar los permisos o cambios recientes.';
          return;
        }
        show(data);
        status.textContent = 'Campaña guardada. Los cambios ya están disponibles en la web.';
      } catch {
        status.textContent = 'No se pudo guardar la campaña. Tus cambios siguen en el formulario.';
      } finally {
        setBusy(false);
      }
    });
    if (db) load();
    else status.textContent = 'La conexión del Centro no está disponible.';
  }

  window.CVStudioSeasonCampaign = { render, bind };
})();
