import { NextResponse } from "next/server";

import { requireOwnerApiSession } from "@/lib/auth-guard";
import { writeAuditLog } from "@/lib/audit";
import { createMockTenant, isE2EMockMode, listMockTenants } from "@/lib/e2e-mock-store";
import { prisma } from "@/lib/prisma";
import { parseJson, tenantCreateSchema } from "@/lib/validators";

export async function GET() {
  const { response } = await requireOwnerApiSession();
  if (response) {
    return response;
  }

  if (isE2EMockMode()) {
    return NextResponse.json({ data: listMockTenants() });
  }

  const tenants = await prisma.tenant.findMany({
    orderBy: {
      createdAt: "desc",
    },
  });

  return NextResponse.json({ data: tenants });
}

export async function POST(request: Request) {
  const { session, response } = await requireOwnerApiSession();
  if (response) {
    return response;
  }

  try {
    const payload = parseJson(tenantCreateSchema, await request.json());
    const operatedBy = session?.user?.email ?? "system";

    if (isE2EMockMode()) {
      const tenant = createMockTenant(payload);
      return NextResponse.json({ data: tenant }, { status: 201 });
    }

    const tenant = await prisma.$transaction(async (tx) => {
      const created = await tx.tenant.create({
        data: payload,
      });

      await writeAuditLog(tx, {
        entityType: "Tenant",
        entityId: created.id,
        action: "CREATE",
        newValues: {
          name: created.name,
          contactPhone: created.contactPhone,
          emergencyContact: created.emergencyContact,
        },
        changeReason: "Created tenant",
        operatedBy,
      });

      return created;
    });

    return NextResponse.json({ data: tenant }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to create tenant",
      },
      { status: 400 }
    );
  }
}
