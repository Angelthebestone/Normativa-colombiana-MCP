// Medido el 2026-12-03 (CREG 70/1998, 30/2018, 174/2021 y DIAN 165/2023): fuera de .panel-fondo-documento quedan menú y visor.
import { cargar, textoDe } from './limpieza.ts'

export function textoAvanceJuridico(html: string): string | null {
  const $ = cargar(html)
  if (!$('.panel-fondo-documento').length) return null
  $('[class*="caja_vja"]').remove()
  return textoDe($, '.panel-fondo-documento')
}
