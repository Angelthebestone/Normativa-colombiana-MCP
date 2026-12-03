/**
 * La plantilla de documento de Avance Jurídico (CREG y normograma de la DIAN):
 * fuera de `.panel-fondo-documento` quedan el menú y la barra del visor, y las
 * cajas «Notas de Vigencia», «Concordancias»… son rótulos de tablas que rellena
 * JavaScript y llegan vacías. Medido el 2026-12-03 en las resoluciones CREG
 * 70/1998, 30/2018 y 174/2021 y en la DIAN 165/2023.
 */
import { CanarioError } from './errores.ts'
import { cargar, textoDe } from './limpieza.ts'

export function textoAvanceJuridico(html: string, documento: string): string {
  const $ = cargar(html)
  if (!$('.panel-fondo-documento').length) {
    throw new CanarioError(`${documento} no trae el contenedor .panel-fondo-documento`)
  }
  $('[class*="caja_vja"]').remove()
  return textoDe($, '.panel-fondo-documento')
}
