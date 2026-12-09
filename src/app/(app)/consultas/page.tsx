import { Suspense } from "react";
import Link from "next/link";
import { ClipboardList, Inbox, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LeadFilters } from "@/components/leads/lead-filters";
import { LeadRow } from "@/components/leads/lead-row";
import { LeadTable } from "@/components/leads/lead-table";
import { PipelineBoard } from "@/components/leads/pipeline-board";
import { Pagination } from "@/components/pagination";
import { RefreshButton } from "@/components/refresh-button";
import { VistaToggle } from "@/components/vista-toggle";
import { getCurrentUser } from "@/lib/api";
import {
  getAvancesPendientesCount,
  getLeads,
  getLeadStats,
  getPipeline,
  getVendedores,
} from "@/lib/queries";
import { getVistaConsultas } from "@/lib/vista";

export const metadata = { title: "Consultas — Lamelas & Chaumont" };

type SearchParams = Promise<Record<string, string | undefined>>;

export default async function ConsultasPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const me = await getCurrentUser();
  const esAdmin = me?.rol === "admin" || me?.rol === "super_admin";

  const vista = await getVistaConsultas();
  const esPipeline = vista === "pipeline";

  const [lista, pipeline, vendedores, stats, avancesPendientes] = await Promise.all([
    esPipeline
      ? Promise.resolve(null)
      : getLeads({
          q: params.q,
          estado: params.estado,
          canal: params.canal,
          clasificacion: params.clasificacion,
          atencion: params.atencion,
          avance: params.avance,
          sinTomar: params.sin_tomar,
          cierre: params.cierre,
          asignado: params.asignado,
          pagina: params.pagina ? Number(params.pagina) : 1,
        }),
    // Pipeline (PIPELINE-KANBAN-01): columnas por etapa con los filtros que aplican.
    esPipeline
      ? getPipeline({ q: params.q, canal: params.canal, asignado: params.asignado })
      : Promise.resolve(null),
    esAdmin ? getVendedores() : Promise.resolve([]),
    esAdmin && !esPipeline ? getLeadStats() : Promise.resolve(null),
    // El vendedor cuenta las suyas; el admin, las de todo el equipo.
    getAvancesPendientesCount(esAdmin ? undefined : me?.id),
  ]);

  const clasif = stats?.por_clasificacion;
  const count = esPipeline
    ? (pipeline?.columnas.reduce((total, c) => total + c.total, 0) ?? 0)
    : (lista?.count ?? 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Consultas</h1>
          <p className="text-sm text-muted-foreground">
            {esAdmin
              ? "Todo lo que entra por el sitio y lo que carga el equipo."
              : "Las consultas asignadas a vos y las de tus propiedades."}{" "}
            {count} en total.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <VistaToggle vista={vista} conPipeline />
          <RefreshButton label="Actualizar consultas" />
          <Button asChild size="sm" className="hidden sm:inline-flex">
            <Link href="/consultas/nueva" prefetch={false}>
              <Plus /> Cargar consulta
            </Link>
          </Button>
        </div>
      </div>

      {clasif && (
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: "Potenciales", value: clasif.potencial ?? 0 },
            { label: "Fantasmas", value: clasif.fantasma ?? 0 },
            { label: "Sin clasificar", value: clasif.sin_clasificar ?? 0 },
          ].map((s) => (
            <div key={s.label} className="rounded-xl border bg-background p-3">
              <p className="text-2xl font-semibold tabular-nums">{s.value}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>
      )}

      {avancesPendientes > 0 && params.avance !== "pendiente" && (
        <Link
          href="/consultas?avance=pendiente"
          prefetch={false}
          className="rounded-xl flex items-center gap-3 border border-amber-200 bg-amber-50 p-3 text-amber-950 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ClipboardList className="size-5 shrink-0 text-amber-700" />
          <p className="text-sm">
            <span className="font-medium">
              {avancesPendientes === 1
                ? "1 consulta espera avance"
                : `${avancesPendientes} consultas esperan avance`}
            </span>
            {esAdmin
              ? ": llevan días en la misma etapa sin novedades."
              : ": movelas a la etapa en que están o dejá un comentario."}{" "}
            <span className="font-medium underline underline-offset-2">Verlas</span>
          </p>
        </Link>
      )}

      <Suspense>
        <LeadFilters
          vendedores={vendedores}
          puedeFiltrarPorVendedor={esAdmin}
          pipeline={esPipeline}
        />
      </Suspense>

      {pipeline ? (
        <PipelineBoard
          columnas={pipeline.columnas}
          meId={me?.id ?? null}
          esAdmin={esAdmin}
          filtros={{ q: params.q, canal: params.canal, asignado: params.asignado }}
        />
      ) : !lista || lista.leads.length === 0 ? (
        <div className="rounded-xl flex flex-col items-center gap-2 border border-dashed p-12 text-center">
          <Inbox className="size-8 text-muted-foreground" />
          <p className="font-medium">No hay consultas para mostrar</p>
          <p className="text-sm text-muted-foreground">
            Cuando alguien escriba desde el sitio público, va a aparecer acá.
          </p>
        </div>
      ) : vista === "tabla" ? (
        <LeadTable leads={lista.leads} />
      ) : (
        <ul className="space-y-2">
          {lista.leads.map((lead) => (
            <LeadRow key={lead.id} lead={lead} />
          ))}
        </ul>
      )}

      {lista && (
        <Pagination page={lista.page} count={lista.count} basePath="/consultas" searchParams={params} />
      )}
    </div>
  );
}
