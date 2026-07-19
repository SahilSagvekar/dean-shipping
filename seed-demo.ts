/**
 * seed-demo.ts
 *
 * Populates realistic-looking demo data so the platform looks "live" when
 * recording a walkthrough video. Safe to run against a staging/demo
 * database — do NOT run against real production data unless you mean to.
 *
 * Usage:
 *   npx tsx seed-demo.ts
 *   (or: npx ts-node seed-demo.ts)
 *
 * Requires: @prisma/client, and DATABASE_URL / DIRECT_URL env vars pointing
 * at the database you want seeded (ideally a demo/staging DB, not prod).
 */

import { PrismaClient, Role, PaymentStatus, VoyageStatus, ContainerType, CargoServiceType, CargoSizeCategory, EquipmentType, EquipmentStatus, ManifestItemStatus, VehicleStatus, IncidentSeverity, IncidentStatus } from "@prisma/client";

const prisma = new PrismaClient();

// ---- Config: tweak these for a quick re-theme between demos ----
const SHIP_NAMES = ["MV Island Trader", "MV Coral Runner", "MV Atlantic Voyager"];
const PORTS = [
  { code: "NAS", name: "Nassau Port" },
  { code: "FRP", name: "Freeport Terminal" },
  { code: "MIA", name: "Miami Gateway" },
  { code: "AND", name: "Andros Landing" },
];

function randomFrom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function daysFromNow(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d;
}

async function main() {
  console.log("Seeding demo data...");

  // ---------- Locations ----------
  const locations = [];
  for (const p of PORTS) {
    const loc = await prisma.location.upsert({
      where: { code: p.code },
      update: {},
      create: { code: p.code, name: p.name, isActive: true },
    });
    locations.push(loc);
  }
  console.log(`Created ${locations.length} locations`);

  // ---------- Users (staff) ----------
  const staffData = [
    { firstName: "Marcus", lastName: "Bethel", role: Role.ADMIN, designation: "Operations Director", email: "marcus.demo@example.com", mobileNumber: "+12420001001" },
    { firstName: "Alicia", lastName: "Ferguson", role: Role.DOCK_MANAGER, designation: "Dock Manager", email: "alicia.demo@example.com", mobileNumber: "+12420001002" },
    { firstName: "Terrence", lastName: "Knowles", role: Role.FREIGHT_AGENT, designation: "Freight Agent", email: "terrence.demo@example.com", mobileNumber: "+12420001003" },
    { firstName: "Danielle", lastName: "Rolle", role: Role.CASHIER_TICKETING_AGENT, designation: "Ticketing Agent", email: "danielle.demo@example.com", mobileNumber: "+12420001004" },
    { firstName: "Kevin", lastName: "Munroe", role: Role.ACCOUNTS, designation: "Accounts", email: "kevin.demo@example.com", mobileNumber: "+12420001005" },
  ];

  const staff = [];
  for (const s of staffData) {
    const user = await prisma.user.upsert({
      where: { email: s.email },
      update: {},
      create: { ...s, isActive: true },
    });
    staff.push(user);
  }

  // ---------- Customer users ----------
  const customerData = [
    { firstName: "Paul", lastName: "Adderley", email: "paul.demo@example.com", mobileNumber: "+12420002001" },
    { firstName: "Renee", lastName: "Cartwright", email: "renee.demo@example.com", mobileNumber: "+12420002002" },
    { firstName: "Owen", lastName: "Sweeting", email: "owen.demo@example.com", mobileNumber: "+12420002003" },
    { firstName: "Michelle", lastName: "Farrington", email: "michelle.demo@example.com", mobileNumber: "+12420002004" },
  ];
  const customers = [];
  for (const c of customerData) {
    const user = await prisma.user.upsert({
      where: { email: c.email },
      update: {},
      create: { ...c, role: Role.USER, isActive: true },
    });
    customers.push(user);
  }
  console.log(`Created ${staff.length} staff + ${customers.length} customer users`);

  // ---------- Equipment ----------
  const equipmentTypes: EquipmentType[] = [EquipmentType.FORKLIFT, EquipmentType.MULE, EquipmentType.CHASSIS, EquipmentType.CONTAINER, EquipmentType.FLAT_RACK];
  const equipmentList = [];
  for (let i = 0; i < 8; i++) {
    const eq = await prisma.equipment.create({
      data: {
        type: randomFrom(equipmentTypes),
        name: `${randomFrom(equipmentTypes)}-${100 + i}`,
        identifier: `EQ-${1000 + i}`,
        locationId: randomFrom(locations).id,
        status: randomFrom([EquipmentStatus.AVAILABLE, EquipmentStatus.OCCUPIED, EquipmentStatus.MAINTENANCE]),
        isActive: true,
      },
    });
    equipmentList.push(eq);
  }
  console.log(`Created ${equipmentList.length} equipment records`);

  // Assign a couple pieces of equipment to staff so the assignment view has data
  for (let i = 0; i < 3; i++) {
    await prisma.equipmentAssignment.create({
      data: {
        equipmentId: equipmentList[i].id,
        assignedToId: randomFrom(staff).id,
        assignedById: staff[0].id,
        notes: "Assigned for active voyage support",
      },
    });
  }

  // ---------- Voyages ----------
  const voyageStatuses = [VoyageStatus.SCHEDULED, VoyageStatus.BOARDING, VoyageStatus.DEPARTED, VoyageStatus.ARRIVED, VoyageStatus.COMPLETED];
  const voyages = [];
  const maxVoyage = await prisma.voyage.findFirst({ orderBy: { voyageNo: "desc" }, select: { voyageNo: true } });
  let voyageNoCounter = (maxVoyage?.voyageNo ?? 1000) + 1;
  for (let i = -3; i <= 4; i++) {
    // spread voyages across past, present, future so the schedule looks active
    const from = randomFrom(locations);
    let to = randomFrom(locations);
    while (to.id === from.id) to = randomFrom(locations);

    const status = i < 0 ? VoyageStatus.COMPLETED : i === 0 ? VoyageStatus.DEPARTED : randomFrom(voyageStatuses);

    const voyage = await prisma.voyage.create({
      data: {
        voyageNo: voyageNoCounter++,
        shipName: randomFrom(SHIP_NAMES),
        date: daysFromNow(i),
        status,
        fromId: from.id,
        toId: to.id,
        maxCargoCapacity: 200,
        maxPassengers: 80,
        currentCargoCount: Math.floor(Math.random() * 150),
        currentPassengers: Math.floor(Math.random() * 60),
        notes: "Regular scheduled run",
      },
    });
    voyages.push(voyage);
  }
  console.log(`Created ${voyages.length} voyages`);

  // ---------- Cargo Bookings + Invoices ----------
  const cargoServiceTypes: CargoServiceType[] = [CargoServiceType.CONTAINER, CargoServiceType.PALLET, CargoServiceType.BOX, CargoServiceType.LUGGAGE, CargoServiceType.BUNDLE];
  const paymentStatuses: PaymentStatus[] = [PaymentStatus.PAID, PaymentStatus.UNPAID, PaymentStatus.PARTIAL];

  for (let i = 0; i < 12; i++) {
    const customer = randomFrom(customers);
    const voyage = randomFrom(voyages);
    const from = randomFrom(locations);
    let to = randomFrom(locations);
    while (to.id === from.id) to = randomFrom(locations);

    const subtotal = Math.round((Math.random() * 800 + 100) * 100) / 100;
    const vatPercent = 12;
    const vatAmount = Math.round(subtotal * (vatPercent / 100) * 100) / 100;
    const totalAmount = Math.round((subtotal + vatAmount) * 100) / 100;
    const paymentStatus = randomFrom(paymentStatuses);

    const booking = await prisma.cargoBooking.create({
      data: {
        userId: customer.id,
        voyageId: voyage.id,
        service: randomFrom(cargoServiceTypes),
        cargoSize: randomFrom([CargoSizeCategory.SMALL, CargoSizeCategory.MEDIUM, CargoSizeCategory.LARGE]),
        type: randomFrom([ContainerType.DRY, ContainerType.FROZEN, ContainerType.COOLER]),
        bookingDate: daysFromNow(-Math.floor(Math.random() * 10)),
        fromLocation: from.name,
        toLocation: to.name,
        contactName: `${customer.firstName} ${customer.lastName}`,
        contactEmail: customer.email,
        contactPhone: customer.mobileNumber,
        address: `${100 + i} Harbour Road`,
        idType: "Driver's License",
        paymentStatus,
        subtotal,
        vatPercent,
        vatAmount,
        totalAmount,
        remark: "Handle with standard care",
      },
    });

    await prisma.invoice.create({
      data: {
        invoiceNo: booking.invoiceNo,
        userId: customer.id,
        cargoBookingId: booking.id,
        subtotal,
        vatPercent,
        vatAmount,
        totalAmount,
        paidAmount: paymentStatus === PaymentStatus.PAID ? totalAmount : paymentStatus === PaymentStatus.PARTIAL ? Math.round(totalAmount * 0.5 * 100) / 100 : 0,
        paymentStatus,
        paidAt: paymentStatus === PaymentStatus.PAID ? new Date() : null,
        dueDate: daysFromNow(7),
      },
    });

    // Occasionally add a manifest item so the loading view has entries
    if (i % 3 === 0) {
      await prisma.manifestItem.create({
        data: {
          voyageId: voyage.id,
          cargoBookingId: booking.id,
          invoiceNo: booking.invoiceNo,
          senderName: `${customer.firstName} ${customer.lastName}`,
          receiverName: "Consignee on file",
          itemDetails: "General cargo, boxed",
          quantity: 1,
          amount: totalAmount,
          status: randomFrom([ManifestItemStatus.PENDING, ManifestItemStatus.LOADED, ManifestItemStatus.DELIVERED]),
        },
      });
    }
  }
  console.log("Created 12 cargo bookings with invoices");

  // ---------- Passenger Bookings + Invoices ----------
  for (let i = 0; i < 6; i++) {
    const customer = randomFrom(customers);
    const voyage = randomFrom(voyages);
    const from = randomFrom(locations);
    let to = randomFrom(locations);
    while (to.id === from.id) to = randomFrom(locations);

    const adultCount = 1 + Math.floor(Math.random() * 3);
    const subtotal = adultCount * 45;
    const vatPercent = 12;
    const vatAmount = Math.round(subtotal * (vatPercent / 100) * 100) / 100;
    const totalAmount = Math.round((subtotal + vatAmount) * 100) / 100;
    const paymentStatus = randomFrom(paymentStatuses);

    const pBooking = await prisma.passengerBooking.create({
      data: {
        userId: customer.id,
        voyageId: voyage.id,
        adultCount,
        childCount: Math.floor(Math.random() * 2),
        infantCount: 0,
        name: `${customer.firstName} ${customer.lastName}`,
        email: customer.email,
        contact: customer.mobileNumber,
        bookingDate: daysFromNow(-Math.floor(Math.random() * 5)),
        fromLocation: from.name,
        toLocation: to.name,
        idType: "Passport",
        paymentStatus,
        subtotal,
        vatPercent,
        vatAmount,
        totalAmount,
      },
    });

    await prisma.invoice.create({
      data: {
        invoiceNo: pBooking.invoiceNo,
        userId: customer.id,
        passengerBookingId: pBooking.id,
        subtotal,
        vatPercent,
        vatAmount,
        totalAmount,
        paidAmount: paymentStatus === PaymentStatus.PAID ? totalAmount : 0,
        paymentStatus,
        paidAt: paymentStatus === PaymentStatus.PAID ? new Date() : null,
        dueDate: daysFromNow(7),
      },
    });
  }
  console.log("Created 6 passenger bookings with invoices");

  // ---------- Vehicle bookings ----------
  for (let i = 0; i < 4; i++) {
    const from = randomFrom(locations);
    let to = randomFrom(locations);
    while (to.id === from.id) to = randomFrom(locations);

    await prisma.vehicle.create({
      data: {
        registrationNo: `BH-${2000 + i}`,
        ownerName: `${randomFrom(customers).firstName} ${randomFrom(customers).lastName}`,
        contactNo: randomFrom(customers).mobileNumber,
        vehicleType: randomFrom(["Sedan", "Pickup Truck", "SUV", "Van"]),
        fromLocation: from.name,
        toLocation: to.name,
        status: randomFrom([VehicleStatus.PENDING, VehicleStatus.IN_DOCK, VehicleStatus.IN_TRANSIT, VehicleStatus.DELIVERED]),
        paymentStatus: randomFrom(paymentStatuses),
        totalAmount: 250,
        bookingDate: daysFromNow(-Math.floor(Math.random() * 5)),
      },
    });
  }
  console.log("Created 4 vehicle bookings");

  // ---------- Incident report (adds realism to ops view) ----------
  await prisma.incidentReport.create({
    data: {
      reportedById: staff[1].id,
      incidentType: "Cargo Damage",
      title: "Minor container scuffing on offload",
      description: "Container corner showed minor scuff marks during offload at dock. No content damage reported.",
      location: locations[0].name,
      severity: IncidentSeverity.LOW,
      status: IncidentStatus.RESOLVED,
      resolution: "Noted on delivery report, customer notified, no claim filed.",
    },
  });
  console.log("Created 1 incident report");

  // ---------- Notifications (populate the bell icon) ----------
  const notifData = [
    { title: "New booking received", message: "A new cargo booking was submitted and is pending review.", type: "booking" },
    { title: "Payment received", message: "An invoice was marked as paid.", type: "payment" },
    { title: "Voyage departing soon", message: "A scheduled voyage departs within 24 hours.", type: "voyage" },
  ];
  for (const n of notifData) {
    await prisma.notification.create({
      data: { ...n, userId: staff[0].id },
    });
  }
  console.log("Created notifications");

  console.log("\nDone. Demo data seeded successfully.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });