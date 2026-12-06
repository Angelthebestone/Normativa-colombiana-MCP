export function fechaPortal(s: string): string | null {
  const t = s.trim()
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const dmy = iso ? null : t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!iso && !dmy) return null
  const dia = Number(iso ? iso[3] : dmy![1])
  const mes = Number(iso ? iso[2] : dmy![2])
  const anio = Number(iso ? iso[1] : dmy![3])
  if (mes < 1 || mes > 12 || anio < 1900 || anio > 2200) return null
  // Día 0 de marzo es el último de febrero: un día que el mes no tiene se rechaza.
  if (dia < 1 || dia > new Date(Date.UTC(anio, mes, 0)).getUTCDate()) return null
  return `${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${anio}`
}
