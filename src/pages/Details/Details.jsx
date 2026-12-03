import React from "react";
import { Link, Navigate, useParams } from "react-router";
import { useFoodRescue } from "../../Context/useFoodRescue";

const Details = () => {
  const { id } = useParams();
  const { donations, ngos } = useFoodRescue();
  const donation = donations.find((item) => item.id === Number(id));

  if (!donation) return <Navigate to="/avlailablefood" replace />;

  const ngoName = (ngoId) =>
    ngos.find((ngo) => ngo.id === ngoId)?.name || "Unknown NGO";
  const allocationStatusLabel = (allocation) =>
    allocation.status === "Matched"
      ? "Waiting for NGO Approval"
      : allocation.status === "Delivery Assigned"
        ? "Approved & Driver Assigned"
        : allocation.status;

  return (
    <div className="secondary min-h-screen w-full py-32">
      <div className="responsive">
        <article className="mx-auto max-w-5xl rounded-xl bg-base-100 p-5 shadow-sm md:p-8">
          <div className="flex flex-col gap-6 md:flex-row">
            {donation.foodImage && (
              <img
                src={donation.foodImage}
                alt={donation.foodName}
                className="h-72 w-full rounded-lg object-cover md:w-80"
                onError={(event) => {
                  event.currentTarget.hidden = true;
                }}
              />
            )}
            <div className="flex-1">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h1 className="text-3xl font-bold">{donation.foodName}</h1>
                <span className="badge badge-secondary">{donation.status}</span>
              </div>
              <p className="mt-2 text-gray-600">
                {donation.foodType} · {donation.quantity} portions
              </p>
              <dl className="mt-5 grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="font-semibold">Pickup point</dt>
                  <dd>{donation.location}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Storage condition</dt>
                  <dd>{donation.storageCondition}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Preparation time</dt>
                  <dd>{new Date(donation.preparedAt).toLocaleString()}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Recorded temperature</dt>
                  <dd>{donation.temperatureC} &deg;C</dd>
                </div>
                <div>
                  <dt className="font-semibold">Unallocated portions</dt>
                  <dd>{donation.unallocatedQuantity}</dd>
                </div>
                {donation.deadlineAtMinutes > 0 && (
                  <div>
                    <dt className="font-semibold">
                      Decision-support deadline (local time)
                    </dt>
                    <dd>
                      {new Date(
                        donation.deadlineAtMinutes * 60000,
                      ).toLocaleString()}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="font-semibold">Donor</dt>
                  <dd>{donation.donorName}</dd>
                </div>
              </dl>
              {donation.notes && (
                <p className="mt-4 text-sm">Notes: {donation.notes}</p>
              )}
            </div>
          </div>

          <section className="mt-8">
            <h2 className="text-xl font-bold">Candidate NGO evaluation</h2>
            <p className="mb-4 text-sm text-gray-600">
              Travel times use estimated RVCE / Mysuru Road graph weights.
              They are simulation estimates, not live routes or traffic.
            </p>
            {donation.matchDiagnostics?.length ? (
              <div className="overflow-x-auto">
                <table className="table bg-white">
                  <thead>
                    <tr>
                      <th>NGO</th>
                      <th>Simulated ETA</th>
                      <th>Allocation</th>
                      <th>Decision</th>
                    </tr>
                  </thead>
                  <tbody>
                    {donation.matchDiagnostics.map((candidate) => (
                      <tr key={candidate.ngoId}>
                        <td>{ngoName(candidate.ngoId)}</td>
                        <td>
                          {candidate.travelMinutes < 0
                            ? "No route"
                            : `${candidate.travelMinutes} min`}
                        </td>
                        <td>{candidate.allocatedQuantity} portions</td>
                        <td>{candidate.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
                No automatic candidate allocation is available. Review the
                recorded evaluation and status in the NGO dashboard.
              </p>
            )}
          </section>

          {donation.appliedFoodRule && (
            <section className="mt-6 rounded-lg bg-green-50 p-4 text-sm">
              <h2 className="font-bold">Applied rule reference</h2>
              <p>
                Version {donation.appliedFoodRule.version}, reviewed by{" "}
                {donation.appliedFoodRule.reviewedBy}
              </p>
              <a
                className="link link-success break-all"
                href={donation.appliedFoodRule.sourceReference}
                target="_blank"
                rel="noreferrer"
              >
                {donation.appliedFoodRule.sourceReference}
              </a>
              <p>
                Configured project buffer:{" "}
                {donation.appliedFoodRule.safetyBufferMinutes} minutes.
              </p>
            </section>
          )}

          {donation.allocations?.length > 0 && (
            <section className="mt-8">
              <h2 className="mb-3 text-xl font-bold">Proposed allocations</h2>
              <div className="grid gap-3 md:grid-cols-2">
                {donation.allocations.map((allocation) => (
                  <div
                    key={allocation.id}
                    className="rounded-lg border border-green-800/20 bg-green-50 p-4"
                  >
                    <div className="flex justify-between gap-2">
                      <strong>{allocation.ngoName}</strong>
                      <span className="badge badge-outline">
                        {allocationStatusLabel(allocation)}
                      </span>
                    </div>
                    <p className="mt-2 text-sm">
                      {allocation.quantity} portions · {allocation.travelMinutes}{" "}
                      min simulated ETA
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="mt-8 flex flex-wrap gap-3">
            <Link className="btn primary text-white" to="/ngo">
              Open NGO Dashboard
            </Link>
            <Link className="btn" to="/avlailablefood">
              Back to Donations
            </Link>
          </div>
          <p className="mt-5 text-xs text-amber-900">
            Any calculated deadline is decision support only, not a guarantee
            of food safety. The NGO must physically inspect the food at
            collection and receipt.
          </p>
        </article>
      </div>
    </div>
  );
};

export default Details;
