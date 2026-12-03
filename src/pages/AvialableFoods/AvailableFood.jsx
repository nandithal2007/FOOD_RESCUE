import React from "react";
import { FaArrowRight } from 'react-icons/fa';
import { Link } from "react-router";
import DonationExpiry from "../../component/DeliveryMap/DonationExpiry";

const AvailableFood = ({allfood}) => {
  return (
    <article className="card bg-base-100 text-left shadow-sm">
      {allfood.foodImage && (
        <figure>
          <img
            src={allfood.foodImage}
            alt={allfood.foodName}
            className="h-64 w-full object-cover"
            onError={(event) => {
              event.currentTarget.hidden = true;
            }}
          />
        </figure>
      )}
      <div className="card-body">
        <div className="flex items-start justify-between gap-2">
          <h2 className="card-title">{allfood.foodName}</h2>
          <span className="badge badge-outline whitespace-nowrap">
            {allfood.status}
          </span>
        </div>
        <p className="text-sm">{allfood.foodType} · {allfood.quantity} portions</p>
        <p className="text-sm">Pickup: {allfood.location}</p>
        <DonationExpiry expiresAt={allfood.expiresAt} />
        {Date.parse(allfood.expiresAt) <= Date.now() && (
          <p className="rounded-xl bg-red-400/10 p-3 text-xs leading-5 text-red-200">
            Expired listings remain visible for review. Standard dispatch is
            blocked unless an NGO explicitly records an inspection exception.
          </p>
        )}
        <p className="line-clamp-2 text-sm text-gray-600">
          {allfood.notes || "No additional notes."}
        </p>
        <div className="card-actions justify-end">
          <Link
            className="flex items-center justify-center gap-1 font-semibold text-green-700"
            to={`/details/${allfood.id}`}
          >
            View matching details <FaArrowRight aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
};

export default AvailableFood;