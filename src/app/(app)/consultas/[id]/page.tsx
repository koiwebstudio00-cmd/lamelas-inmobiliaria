import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Home, Mail, MessageSquare, Phone, UserCheck } from "lucide-react";
import { WhatsappIcon } from "@/components/icons/whatsapp-icon";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CanalBadge,
  LeadAtencionBadge,
  LeadAvancePendienteBadge,
  LeadSinTomarBadge,
} from "@/components/leads/estado-badge";
import { MOTIVOS_DERIVACION } from "@/lib/types";
import { ChatComposer } from "@/components/leads/chat-composer";
import { ChatHeader } from "@/components/leads/chat-header";
import { LeadAssignSelect } from "@/components/leads/lead-assign-select";
import { LeadConversation } from "@/components/leads/lead-conversation";
import { LeadEditarDatos } from "@/components/leads/lead-editar-datos";
import { LeadEliminar } from "@/components/leads/lead-eliminar";
import { LeadEtapaSelect } from "@/components/leads/lead-etapa-select";
import { LeadFicha } from "@/components/leads/lead-ficha";
import { LeadHistorial } from "@/components/leads/lead-historial";
import { LeadNotes } from "@/components/leads/lead-notes";
import { LeadTakeButton } from "@/components/leads/lead-take-button";
import { getCurrentUser } from "@/lib/api";
import { getConversacionDeLead, getLead, getVendedores } from "@/lib/queries";
import { formatDateTime, waLink } from "@/lib/utils";

export const metadata = { title: "Consulta — Lamelas & Chaumont" };

export default async function ConsultaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [lead, me, chat] = await Promise.all([
    getLead(id),
    getCurrentUser(),
    getConversacionDeLead(id),
  ]);

  if (!lead) notFound();
  const waUrl = waLink(lead.telefono, lead.canal);

  const esAdmin = me?.rol === "admin" || me?.rol === "super_admin";
  const puedeTomar = esAdmin || !lead.assigned_to || lead.assigned_to === me?.id;
  const puedeTomarseDesdeChat =
    chat?.conversacion.estado === "bot" || chat?.conversacion.estado === "esperando_humano";
  const vendedores = esAdmin ? await getVendedores() : [];
  // Etapa y ficha las cambia el responsable o un admin (PIPELINE-KANBAN-01,
  // FICHA-LEAD-01). La API valida lo mismo; esto solo decide qué se muestra.
  const esResponsable = esAdmin || (!!me && lead.assigned_to === me.id);

  // La ficha arriba de todo: en el celular antes del chat, en escritorio
  // primera en la columna lateral.
  const fichaCard = (
    <Card>
      <CardHeader className="border-b bg-muted/40 py-3">
        <CardTitle className="text-base">Ficha</CardTitle>
      </CardHeader>
      <CardContent className="pt-4">
        <LeadFicha
          leadId={lead.id}
          ficha={lead.ficha}
          puedeEditar={esResponsable}
          conConversacion={!!chat}
        />
      </CardContent>
    </Card>
  );

  return (
    // En lg el detalle ocupa el alto de pantalla (100dvh menos header 3.5rem +
    // padding 3rem del layout) y cada columna scrollea por dentro; en mobile es
    // flujo normal y scrollea la página.
    <div className="space-y-4 lg:flex lg:h-[calc(100dvh-6.5rem)] lg:flex-col">
      <div className="space-y-4 lg:shrink-0">
        <Button asChild variant="outline" size="sm">
          <Link href="/consultas" prefetch={false}>
            <ArrowLeft /> Volver
          </Link>
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            {/* En escritorio el nombre y el número van en el encabezado del chat. */}
            <h1 className="text-2xl font-semibold lg:sr-only">{lead.nombre}</h1>
            <p className="text-sm text-muted-foreground">
              <span className="lg:hidden">{lead.telefono ? `${lead.telefono} · ` : ""}</span>
              Entró el {formatDateTime(lead.created_at)}
            </p>
            {(lead.derivacion?.pendiente || lead.avance_pendiente) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {lead.derivacion?.pendiente && (
                  <LeadAtencionBadge motivo={lead.derivacion.motivo} />
                )}
                {lead.avance_pendiente && <LeadAvancePendienteBadge />}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Columna principal: la conversación (o la consulta suelta) */}
        <div className="min-w-0 space-y-4 lg:min-h-0 lg:overflow-hidden">
          {!lead.tomado_at && puedeTomar && !puedeTomarseDesdeChat ? (
            <div className="rounded-xl flex flex-wrap items-center justify-between gap-3 border border-amber-200 bg-amber-50 p-4">
              <div className="flex items-start gap-2">
                <UserCheck className="mt-0.5 size-5 shrink-0 text-amber-700" />
                <div>
                  <p className="text-sm font-medium text-amber-950">
                    Consulta pendiente de atención
                  </p>
                  {lead.derivacion?.pendiente && (
                    <p className="text-sm font-medium text-amber-900">
                      Martina la derivó: {MOTIVOS_DERIVACION[lead.derivacion.motivo].toLowerCase()} ·
                      esperando desde {formatDateTime(lead.derivacion.asignado_at)}
                    </p>
                  )}
                  <p className="text-sm text-amber-800">
                    Al tomarla, se te asignará y quedará registrada a tu nombre.
                  </p>
                </div>
              </div>
              <LeadTakeButton leadId={lead.id} />
            </div>
          ) : null}

          <div className="lg:hidden">{fichaCard}</div>

          {chat ? (
            <LeadConversation
              conversacion={chat.conversacion}
              mensajes={chat.mensajes}
              leadNombre={lead.nombre}
              telefono={lead.telefono}
              waUrl={waUrl}
              atencionExterna={lead.tomado_origen === "whatsapp_business_app"}
            />
          ) : (
            // Sin chat con Martina (formulario o carga manual): mismo marco de
            // chat, con la consulta como primer mensaje.
            <Card className="overflow-hidden lg:flex lg:h-full lg:min-h-0 lg:flex-col">
              <ChatHeader
                nombre={lead.nombre}
                telefono={lead.telefono}
                estado={lead.canal === "manual" ? "Cargada a mano" : "Llegó por el formulario"}
                className="lg:shrink-0"
                acciones={
                  waUrl ? (
                    <Button asChild variant="ghost" size="icon" aria-label="Abrir en WhatsApp" title="Abrir en WhatsApp">
                      <a href={waUrl} target="_blank" rel="noopener noreferrer">
                        <WhatsappIcon className="text-emerald-600" />
                      </a>
                    </Button>
                  ) : null
                }
              />
              <div className="min-h-48 space-y-1 p-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                <div className="max-w-[85%] rounded-lg border bg-background px-3 py-2 text-sm shadow-xs">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <MessageSquare className="size-3.5" /> La consulta
                  </p>
                  <p className="mt-1 whitespace-pre-wrap">{lead.mensaje}</p>
                  <p className="mt-1 text-right text-[11px] text-muted-foreground">
                    {formatDateTime(lead.created_at)}
                  </p>
                </div>
              </div>
              <div className="lg:shrink-0">
                <ChatComposer />
              </div>
            </Card>
          )}
        </div>

        {/* Sidebar: datos del lead, resumen del agente y notas internas.
            Scrollea por dentro en lg para ver toda la info sin mover la página. */}
        <div className="space-y-4 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
          <div className="hidden lg:block">{fichaCard}</div>

          <Card>
            <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 border-b bg-muted/40 py-3">
              <CardTitle className="text-base">Datos del lead</CardTitle>
              <LeadEditarDatos leadId={lead.id} nombre={lead.nombre} email={lead.email} />
            </CardHeader>
            <CardContent className="space-y-4 pt-4 text-sm">
              {/* id="avances": los avisos viejos de "pedido de avance" linkean acá. */}
              <div id="avances" className="scroll-mt-20 space-y-1.5">
                <p className="text-muted-foreground">Etapa</p>
                <LeadEtapaSelect
                  leadId={lead.id}
                  nombre={lead.nombre}
                  etapa={lead.etapa}
                  motivoPerdida={lead.motivo_perdida}
                  etapaDesde={lead.etapa_desde}
                  recontactoVenceAt={lead.recontacto_vence_at}
                  puedeMover={esResponsable}
                  cierre={{
                    operacion: lead.operacion_cierre,
                    propiedad: lead.propiedad_cierre,
                    cerrado_at: lead.cerrado_at,
                  }}
                  propiedadConsultada={lead.propiedad}
                />
              </div>

              {lead.derivacion && (
                <div className="space-y-1.5">
                  <p className="text-muted-foreground">Derivación de Martina</p>
                  <p className="font-medium">{MOTIVOS_DERIVACION[lead.derivacion.motivo]}</p>
                  <p className="text-xs text-muted-foreground">
                    {lead.derivacion.pendiente ? "Sin tomar · " : "Ya tomada · "}
                    {formatDateTime(lead.derivacion.asignado_at)}
                  </p>
                </div>
              )}

              <div className="space-y-1.5">
                <p className="text-muted-foreground">Asignado</p>
                {esAdmin ? (
                  <LeadAssignSelect
                    leadId={lead.id}
                    assignedTo={lead.assigned_to}
                    vendedores={vendedores}
                  />
                ) : (
                  <p className="font-medium">{lead.asignado ?? "Sin asignar"}</p>
                )}
              </div>

              <div className="space-y-1.5 border-t pt-3">
                <p className="text-muted-foreground">Atención</p>
                {lead.tomado_at ? (
                  <div>
                    <p className="font-medium">
                      {lead.tomado_origen === "whatsapp_business_app"
                        ? "Atendida desde WhatsApp Business"
                        : `Tomada por ${lead.tomado_por_nombre ?? "un usuario del equipo"}`}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(lead.tomado_at)}
                    </p>
                  </div>
                ) : (
                  <LeadSinTomarBadge />
                )}
              </div>

              <dl className="space-y-2 border-t pt-3">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Origen</dt>
                  <dd>
                    <CanalBadge canal={lead.canal} />
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Teléfono</dt>
                  <dd className="text-right font-medium">
                    {lead.telefono ? (
                      <a
                        href={`tel:${lead.telefono.replace(/\s/g, "")}`}
                        className="inline-flex items-center gap-1 hover:underline"
                      >
                        <Phone className="size-3.5" /> {lead.telefono}
                      </a>
                    ) : (
                      "—"
                    )}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Email</dt>
                  <dd className="text-right font-medium">
                    {lead.email ? (
                      <a
                        href={`mailto:${lead.email}`}
                        className="inline-flex items-center gap-1 break-all hover:underline"
                      >
                        <Mail className="size-3.5" /> {lead.email}
                      </a>
                    ) : (
                      "—"
                    )}
                  </dd>
                </div>
              </dl>

              {/* Cualquier canal: también las del formulario, con el teléfono como
                  lo escribió el cliente (waLink lo normaliza o devuelve null). */}
              {waUrl && (
                <Button asChild variant="outline" size="sm" className="w-full">
                  <a href={waUrl} target="_blank" rel="noopener noreferrer">
                    <WhatsappIcon /> Abrir WhatsApp
                  </a>
                </Button>
              )}
            </CardContent>
          </Card>

          {lead.propiedad && (
            <Card>
              <CardHeader className="flex-row items-center gap-2 space-y-0 border-b bg-muted/40 py-3">
                <Home className="size-5 text-primary" />
                <CardTitle className="text-base">Consultó por</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pt-4">
                <div className="min-w-0">
                  <p className="truncate font-medium">{lead.propiedad.titulo}</p>
                  {lead.propiedad.operacion && (
                    <p className="text-sm capitalize text-muted-foreground">
                      {lead.propiedad.operacion}
                    </p>
                  )}
                </div>
                <Button asChild variant="outline" size="sm" className="w-full">
                  <Link href={`/propiedades/${lead.propiedad.id}`} prefetch={false}>
                    Ver la propiedad
                  </Link>
                </Button>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="border-b bg-muted/40 py-3">
              <CardTitle className="text-base">Historial y notas</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <LeadNotes leadId={lead.id} notas={lead.notas} soloFormulario />
              <div className="border-t pt-4">
                <LeadHistorial items={lead.historial} />
              </div>
            </CardContent>
          </Card>

          {esAdmin && <LeadEliminar leadId={lead.id} />}
        </div>
      </div>
    </div>
  );
}
