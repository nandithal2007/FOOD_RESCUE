import React from "react";
import { Link } from "react-router";
import { FaArrowRight } from "react-icons/fa6";

const FeaturedFood = ({ food, actionPath, actionLabel }) => {
  const { foodName, foodImage, status, quantity } = food;
  return (
   <div className="card bg-base-100  shadow-sm">
  <figure>
    <img
      src={foodImage}
      alt={foodName}
      className="h-72 w-full object-cover"
      onError={(event) => {
        event.currentTarget.hidden = true;
      }}
    />
      
  </figure>
  <div className="card-body">
    <h2 className="card-title">
      {foodName}
      <div className="badge badge-secondary">{status}</div>
    </h2>
    <p>{quantity} portions</p>
    <p>Notes: {food.notes || "No additional notes."}</p>
    <div className="card-actions flex items-center justify-end">

      <Link className="text-green-700 font-semibold flex items-center justify-center gap-1" to={actionPath}>{actionLabel} <span><FaArrowRight /></span></Link>
      
      
    </div>
  </div>
</div>
  );
};

export default FeaturedFood;
