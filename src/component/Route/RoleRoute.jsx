import React from "react";
import { useContext } from "react";
import { Navigate, useLocation } from "react-router";
import { AuthContext } from "../../Context/AuthContext";

const RoleRoute = ({ requiredMode, children }) => {
  const { user } = useContext(AuthContext);
  const location = useLocation();
  const role = user?.role === "ngo" ? "ngo" : "donor";

  if (role !== requiredMode) {
    return (
      <Navigate
        replace
        to={role === "ngo" ? "/ngo" : "/donor"}
        state={{ blockedPath: location.pathname }}
      />
    );
  }

  return children;
};

export default RoleRoute;
