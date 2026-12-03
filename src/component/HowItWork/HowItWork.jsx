import React from "react";
import {
  FaHandHoldingHeart,
  FaPlusCircle,
  FaRoute,
  FaUtensils,
} from "react-icons/fa";
import { motion as Motion } from "motion/react";
import { useFoodRescue } from "../../Context/useFoodRescue";

const HowItWork = () => {
  const { mode } = useFoodRescue();
  const steps =
    mode === "donor"
      ? [
          {
            icon: FaPlusCircle,
            title: "Share a surplus",
            text: "Record the food, preparation time, storage, and pickup point.",
            number: "01",
          },
          {
            icon: FaRoute,
            title: "Find a viable route",
            text: "Category estimates, route times, opening hours, and NGO capacity are checked.",
            number: "02",
          },
          {
            icon: FaHandHoldingHeart,
            title: "Follow the match",
            text: "See proposed allocations, unallocated portions, and status history.",
            number: "03",
          },
          {
            icon: FaUtensils,
            title: "Confirm the handoff",
            text: "Track pickup and transit through the NGO's physical receipt inspection.",
            number: "04",
          },
        ]
      : [
          {
            icon: FaRoute,
            title: "Review priorities",
            text: "Deadline-aware proposals are ordered by feasible arrival time.",
            number: "01",
          },
          {
            icon: FaHandHoldingHeart,
            title: "Assign a courier",
            text: "Choose an available delivery person for your NGO's pickup.",
            number: "02",
          },
          {
            icon: FaPlusCircle,
            title: "Record the journey",
            text: "Update pickup, transit, and arrival as the food moves.",
            number: "03",
          },
          {
            icon: FaUtensils,
            title: "Inspect and receive",
            text: "Record the quantity and physical condition before completion.",
            number: "04",
          },
        ];

  return (
    <section className="relative overflow-hidden py-20 sm:py-24">
      <div className="responsive grid gap-12 lg:grid-cols-[0.7fr_1.3fr] lg:items-end">
        <div className="max-w-lg">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E5B869]">
            A clear path from kitchen to community
          </p>
          <h2 className="mt-4 text-4xl leading-tight text-[#F5F3EE] sm:text-5xl">
            {mode === "donor"
              ? "Less waste. More meaningful handoffs."
              : "From matched meal to confirmed delivery."}
          </h2>
          <p className="mt-5 leading-7 text-[#A8B8B2]">
            {mode === "donor"
              ? "Each step is visible, from the first listing to the receiving organization's physical inspection."
              : "A transparent workflow keeps capacity, courier assignment, and receipt details together."}
          </p>
          <div className="mt-8 h-px w-24 bg-[#D4A359]/60" />
          <p className="mt-5 text-sm text-[#82928C]">
            {mode === "ngo"
              ? "Routing uses Dijkstra's shortest path; perishable priorities use a min-heap."
              : "Illustrative category deadlines support coordination; NGOs must inspect food in person."}
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {steps.map(({ icon, title, text, number }, index) => (
            <Motion.article
              key={title}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, delay: index * 0.07 }}
              className="group rounded-2xl border border-[#D4A359]/15 bg-[#183029]/65 p-5 transition hover:-translate-y-1 hover:border-[#D4A359]/40 hover:bg-[#183029]"
            >
              <div className="flex items-start justify-between">
                {React.createElement(icon, {
                  className: "text-2xl text-[#E5B869]",
                  "aria-hidden": true,
                })}
                <span className="font-editorial text-sm text-[#82928C]">
                  {number}
                </span>
              </div>
              <h3 className="mt-7 text-xl text-[#F5F3EE]">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-[#A8B8B2]">{text}</p>
            </Motion.article>
          ))}
        </div>
      </div>
    </section>
  );
};

export default HowItWork;
