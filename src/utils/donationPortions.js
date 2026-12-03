const nonNegativeInteger = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : 0;
};

export const getDonationPortionSummary = (donation = {}) => {
  const totalPortions = nonNegativeInteger(
    donation.quantity ?? donation.portions,
  );
  const allocations = Array.isArray(donation.allocations)
    ? donation.allocations
    : [];
  const deliveredPortions = Math.min(
    totalPortions,
    allocations.reduce((total, allocation) => {
      if (allocation.status !== "Delivered") return total;
      return (
        total +
        nonNegativeInteger(allocation.receivedQuantity ?? allocation.quantity)
      );
    }, 0),
  );
  const unallocatedPortions = Math.min(
    Math.max(0, totalPortions - deliveredPortions),
    nonNegativeInteger(
      donation.unallocatedQuantity ??
        donation.unallocatedPortions ??
        donation.remainingPortions,
    ),
  );

  return {
    totalPortions,
    deliveredPortions,
    remainingPortions: Math.max(0, totalPortions - deliveredPortions),
    unallocatedPortions,
  };
};
