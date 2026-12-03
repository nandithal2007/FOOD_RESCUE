const parsedTime = (value) => {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : 0;
};

export const latestActivityTime = (item) => {
  const donation = item.donation || item;
  const allocation = item.allocation;
  const timestamps = [
    donation.createdAt,
    donation.updatedAt,
    ...(donation.history || []).map((event) => event.at),
    ...(donation.allocations || []).flatMap((entry) => [
      entry.createdAt,
      entry.updatedAt,
      entry.assignedAt,
    ]),
    allocation?.createdAt,
    allocation?.updatedAt,
    allocation?.assignedAt,
  ];
  return Math.max(0, ...timestamps.map(parsedTime));
};

export const compareLatestActivity = (left, right) =>
  latestActivityTime(right) - latestActivityTime(left) ||
  (Number(right.donation?.id ?? right.id) || 0) -
    (Number(left.donation?.id ?? left.id) || 0);

export const isHistoricalDonation = (donation, now = Date.now()) => {
  const expiry = Date.parse(
    donation.estimatedExpiryAt || donation.expiresAt,
  );
  return (
    ["Delivered", "Cancelled", "Expired"].includes(donation.status) ||
    (Number.isFinite(expiry) && expiry <= now)
  );
};
