import { NextResponse } from "next/server";

import { requireOwnerApiSession } from "@/lib/auth-guard";
import { writeAuditLog } from "@/lib/audit";
import { applyMockTenantUpdate, deleteMockTenant, isE2EMockMode } from "@/lib/e2e-mock-store";
import { prisma } from "@/lib/prisma";
import { parseJson, tenantUpdateSchema } from "@/lib/validators";

type Params = {
  params: Promise<{
    id: string;
  }>;
};

export async function PATCH(request: Request, { params }: Params) {
  const { session, response } = await requireOwnerApiSession();
  if (response) {
    return response;
  }

  try {
    const payload = parseJson(tenantUpdateSchema, await request.json());
    const { id } = await params;
    const operatedBy = session?.user?.email ?? "system";

    if (isE2EMockMode()) {
      const tenant = applyMockTenantUpdate({
        id,
        name: payload.name,
        contactPhone: payload.contactPhone,
        emergencyContact: payload.emergencyContact,
      });

      if (!tenant) {
        throw new Error("Tenant not found");
      }

      return NextResponse.json({ data: tenant });
    }

    const tenant = await prisma.$transaction(async (tx) => {
      const previous = await tx.tenant.findUnique({
        where: {
          id,
        },
      });

      if (!previous) {
        throw new Error("Tenant not found");
      }

      const updated = await tx.tenant.update({
        where: {
          id,
        },
        data: payload,
      });

      await writeAuditLog(tx, {
        entityType: "Tenant",
        entityId: updated.id,
        action: "UPDATE",
        oldValues: {
          name: previous.name,
          contactPhone: previous.contactPhone,
          emergencyContact: previous.emergencyContact,
        },
        newValues: {
          name: updated.name,
          contactPhone: updated.contactPhone,
          emergencyContact: updated.emergencyContact,
        },
        changeReason: "Updated tenant",
        operatedBy,
      });

      return updated;
    });

    return NextResponse.json({ data: tenant });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to update tenant",
      },
      { status: 400 }
    );
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  const { session, response } = await requireOwnerApiSession();
  if (response) {
    return response;
  }

  try {
    const { id } = await params;
    const operatedBy = session?.user?.email ?? "system";

    if (isE2EMockMode()) {
      const deleted = deleteMockTenant(id);
      if (!deleted) {
        throw new Error("Tenant not found");
      }

      return NextResponse.json({ data: deleted });
    }

    const tenant = await prisma.$transaction(async (tx) => {
      const previous = await tx.tenant.findUnique({
        where: {
          id,
        },
        include: {
          _count: {
            select: {
              contracts: true,
            },
          },
        },
      });

      if (!previous) {
        throw new Error("Tenant not found");
      }

      if (previous._count.contracts > 0) {
        throw new Error("Tenant has related contracts and cannot be deleted");
      }

      const deleted = await tx.tenant.delete({
        where: {
          id,
        },
      });

      await writeAuditLog(tx, {
        entityType: "Tenant",
        entityId: deleted.id,
        action: "DELETE",
        oldValues: {
          name: previous.name,
          contactPhone: previous.contactPhone,
          emergencyContact: previous.emergencyContact,
        },
        changeReason: "Deleted tenant",
        operatedBy,
      });

      return deleted;
    });

    return NextResponse.json({ data: tenant });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to delete tenant",
      },
      { status: 400 }
    );
  }
}
