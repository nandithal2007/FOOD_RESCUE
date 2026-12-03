import { useContext } from "react";
import { Navigate } from "react-router";
import { AuthContext } from "../../Context/AuthContext";

const RoleDashboardFallback = () => {
  const { user, loading } = useContext(AuthContext);

  if (loading) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center">
        <span
          className="loading loading-bars loading-xl text-[#D4A359]"
          aria-label="Restoring your FoodRescue session"
        />
      </div>
    );
  }

  const destination = user ? (user.role === "ngo" ? "/ngo" : "/donor") : "/";
  return <Navigate to={destination} replace />;
};

export default RoleDashboardFallback;
