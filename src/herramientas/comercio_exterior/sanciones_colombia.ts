import { hallado, type Linea, type Respuesta } from '../../fuentes/comercio/catalogo.ts'

const GESTOR = 'https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=280496'

// Leído con la herramienta norma el 2026-12-29 (gestor:280496); SUIN no respondió y la vigencia no consta allí.
const LEY_2586: Linea = {
  titulo: 'Ley 2586 de 2026 — régimen sancionatorio y decomiso de mercancías en materia de aduanas',
  datos: [
    ['Artículo 1 (objeto, texto literal)', 'La presente ley tiene por objeto establecer disposiciones que constituyen el régimen sancionatorio y el decomiso de mercancías en materia de aduanas, así como el procedimiento aplicable a seguir por la Unidad Administrativa Especial Dirección de Impuestos y Aduanas Nacionales -DIAN […]'],
    ['Artículo 114 (vigencia, texto literal)', 'La presente Ley entra a regir a partir de su promulgación y deroga el Decreto Ley 920 de 2023 y el artículo 51 de la Ley 1762 de 2015.'],
    ['Antecedente, según las notas del normograma de la DIAN', 'El Decreto Ley 920 de 2023 figura «INEXEQUIBLE, por consecuencia, con efectos diferidos hasta el 20 de junio de 2026, Sentencia C-072-25».'],
    ['Vigencia', 'No consta en SUIN (no respondió al comprobarlo); léela con norma, ref "gestor:280496".'],
    ['Comprobado', '2026-12-29'],
  ],
  enlace: GESTOR,
}

/** El régimen sancionatorio aduanero que se enlaza al importar; no se calculan multas. */
export const sancionesColombia = (desde: number): Respuesta =>
  hallado(
    { tipo: 'parcial', motivo: 'Se enlaza la ley y se citan dos artículos; no se traslada el articulado ni se calcula ninguna multa.', enlace: GESTOR },
    [LEY_2586],
    { desde, cuantos: 1 },
    ['Las reformas posteriores al 2026-12-29 no están aquí: compruébalas con norma (historial) antes de decidir.'],
  )
