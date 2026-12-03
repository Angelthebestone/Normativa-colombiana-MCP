import { CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar } from '../../nucleo/parse/limpieza.ts'

// Los botones «Ver Diario» usan j_idt<k> autogenerado (cambió de 34 a 35, medido el 2026-11-19);
// enviar uno abre el detalle de esa fila en vez de buscar.
function esBoton(el: { tagName: string; attribs: Record<string, string> }): boolean {
  if (el.tagName === 'button') return true
  return el.tagName === 'input' && /^(?:submit|button|image|reset)$/i.test(el.attribs['type'] ?? '')
}

export function leerFormulario(html: string): { action: string; campos: Record<string, string> } {
  const $ = cargar(html)
  const $form = $('form#frmConDiario')
  if (!$form.length) throw new CanarioError('la consulta del Diario Oficial ya no trae el formulario frmConDiario')
  if (!$('#dtbDiariosOficiales').length) {
    throw new CanarioError('la consulta del Diario Oficial ya no trae la tabla dtbDiariosOficiales')
  }

  const campos: Record<string, string> = {}
  $form.find('[name]').each((_, el) => {
    const $el = $(el)
    const nombre = $el.attr('name')
    if (!nombre || esBoton(el)) return
    // Un <select> viaja con el valor de su opción marcada, no con el del atributo.
    campos[nombre] =
      el.tagName === 'select'
        ? ($el.find('option[selected]').first().attr('value') ?? $el.find('option').first().attr('value') ?? '')
        : ($el.attr('value') ?? '')
  })
  return { action: $form.attr('action') ?? '', campos }
}

export function viewStateDe(html: string): string {
  return cargar(html)('input[name="javax.faces.ViewState"]').first().attr('value') ?? ''
}
