import type { Producto, StockTalle } from '@/types'
import { fotosDeModelo, MODELOS_DRIVE, OTROS_MODELOS } from '@/data/modelosDrive'

const TALLES = ['35', '36', '37', '38', '39', '40', '41', '42', '43', '44']

/**
 * Stock base: todos los modelos tienen al menos 1 par de cada talle, del 35 al 44.
 * Desde el panel se suma lo que haya de más y se descuenta lo que se vende (se guarda en Supabase).
 */
const stockDe = (id: number): StockTalle[] => TALLES.map((talle) => ({ producto_id: id, talle, cantidad: 1 }))

/**
 * Modelos de Drive que reemplazan a uno que ya existía (mismo par, foto nueva).
 * Conservan el id anterior para no romper pedidos ni ediciones hechas en el panel.
 */
const MISMO_ID: Record<string, number> = {
  'Nike SB Dunk Panda': 1,
  'Adidas Samba Clásicas': 3,
  'Nike Air Force One': 21,
  'Nike SB Dunk Grises': 23,
  'Nike SB Dunk Total Black': 24,
  'Nike SB Dunk Chocolate': 25,
  // Los tres primeros con fotos reales (antes "530 Silver", "Dunk Low Crema" y "Samba Verde/Verdes")
  'New Balance 530 Platino': 32,
  'Nike SB Dunk Total White': 33,
  'Adidas Samba White Green': 34,
}
const NUEVOS = new Set([32, 33, 34, 35])

let siguienteId = 36
const conFotosDeEstudio: Producto[] = MODELOS_DRIVE.map((m) => {
  const id = MISMO_ID[m.nombre] ?? siguienteId++
  return {
    id,
    nombre: m.nombre,
    marca: m.marca,
    categoria: m.categoria,
    precio: m.precio,
    precioAntes: m.precioAntes,
    imagenes: fotosDeModelo(m),
    descripcion: '',
    stock: stockDe(id),
    nuevo: NUEVOS.has(id) || undefined,
  }
})

/**
 * Catálogo de la tienda: los modelos con fotos de estudio (Drive) + el New Balance 740 de las primeras fotos del negocio.
 * Los modelos viejos de la página anterior (fotos con la zapatilla en la mano) se sacaron.
 * Los precios son de referencia: desde el panel se cambian y se guardan en Supabase.
 */
export const MOCK_PRODUCTOS: Producto[] = [
  ...conFotosDeEstudio,
  { ...OTROS_MODELOS[0], id: 35, descripcion: '', stock: stockDe(35), nuevo: true },
]
