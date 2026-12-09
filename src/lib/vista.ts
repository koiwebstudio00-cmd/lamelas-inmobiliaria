import { cookies } from "next/headers";

/**
 * Vista de las listas del panel. La preferencia vive en una cookie propia (no
 * en la URL) para que sea una decisión del usuario y no del link: elegís una
 * vez y te sigue por todas las secciones y en la próxima sesión.
 */
export type Vista = "tabla" | "cards";

export const VISTA_COOKIE = "vista";
export const VISTA_POR_DEFECTO: Vista = "tabla";

export function esVista(valor: string | undefined): valor is Vista {
  return valor === "tabla" || valor === "cards";
}

/**
 * Consultas suma una tercera vista, el pipeline (PIPELINE-KANBAN-01). Va en
 * una cookie aparte para no dejar a Propiedades con una vista que no tiene.
 */
export type VistaConsultas = Vista | "pipeline";
export const VISTA_CONSULTAS_COOKIE = "vista_consultas";

export function esVistaConsultas(valor: string | undefined): valor is VistaConsultas {
  return valor === "pipeline" || esVista(valor);
}

export async function getVistaConsultas(): Promise<VistaConsultas> {
  const cookieStore = await cookies();
  if (cookieStore.get(VISTA_CONSULTAS_COOKIE)?.value === "pipeline") return "pipeline";
  return getVista();
}

/** Lee la preferencia en un Server Component. */
export async function getVista(): Promise<Vista> {
  const cookieStore = await cookies();
  const valor = cookieStore.get(VISTA_COOKIE)?.value;
  return esVista(valor) ? valor : VISTA_POR_DEFECTO;
}
