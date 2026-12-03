const normalize = (value) => String(value || "").trim().toLowerCase();

const ACCEPTED_ALLOCATION_STATUSES = new Set([
  "Delivery Assigned",
  "Picked Up",
  "In Transit",
  "Arrived",
  "Received",
  "Delivered",
]);

export const getAcceptedAllocations = (donation) =>
  (donation?.allocations || []).filter((allocation) =>
    ACCEPTED_ALLOCATION_STATUSES.has(allocation.status),
  );

export const donationBelongsToDonor = (donation, user) => {
  if (!donation || !user) return false;
  if (donation.donorId && user.uid && donation.donorId === user.uid) return true;

  const donationEmail = normalize(donation.donorEmail);
  const userEmail = normalize(user.email);
  if (donationEmail && userEmail && donationEmail === userEmail) return true;

  return (
    !donation.donorId &&
    !donation.donorEmail &&
    normalize(donation.donorName) !== "" &&
    normalize(donation.donorName) === normalize(user.displayName || user.name)
  );
};
