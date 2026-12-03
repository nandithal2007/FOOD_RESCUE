import { createBrowserRouter, Navigate } from "react-router";
import Root from "../Root/Root";
import Home from "../../pages/Home/Home";
import Login from "../../pages/Login/Login";
import SignUp from "../../pages/Registration/SignUp"
import AvialableFoods from "../../pages/AvialableFoods/AvialableFoods";
import PrivetRout from "./PrivetRout"
import AddFood from "../../pages/AddFood/AddFood"
import ManageFood from "../../pages/ManageFood/ManageFood"
import Error from "../ErrorPage/Error";
import RoleRoute from "./RoleRoute";
import NGODashboard from "../../pages/NGODashboard/NGODashboard";
import Details from "../../pages/Details/Details";
import Transit from "../../pages/Transit";
import RoleDashboardFallback from "./RoleDashboardFallback";

export const router = createBrowserRouter([
    {
      path: "/",
      element: <Root></Root>,
      errorElement:<Error></Error>,
      children:[
        {index:true, Component:Home},
        {
          path:"/login",
          Component:Login
        },
        {
          path:'/signup',
          Component:SignUp
        },
        {
          path:'/avlailablefood',
          element:<PrivetRout><RoleRoute requiredMode="ngo"><AvialableFoods /></RoleRoute></PrivetRout>
        },
        {
          path:'/availablefoods',
          element:<PrivetRout><RoleRoute requiredMode="ngo"><AvialableFoods /></RoleRoute></PrivetRout>
        },
        {
          path:'/donor',
          element:<PrivetRout><RoleRoute requiredMode="donor"><ManageFood /></RoleRoute></PrivetRout>
        },
        {
          path:'/addfood',
          element:<PrivetRout><RoleRoute requiredMode="donor"><AddFood /></RoleRoute></PrivetRout>
        },
        {
          path:'/donate',
          element:<PrivetRout><RoleRoute requiredMode="donor"><AddFood /></RoleRoute></PrivetRout>
        },
        {
          path:'/managefood',
          element:<PrivetRout><RoleRoute requiredMode="donor"><ManageFood /></RoleRoute></PrivetRout>
        },
        {
          path:'/ngo',
          element:<PrivetRout><RoleRoute requiredMode="ngo"><NGODashboard /></RoleRoute></PrivetRout>
        },
        {
          path:'/foodrequest',
          element:<PrivetRout><RoleRoute requiredMode="ngo"><Navigate to="/ngo" replace /></RoleRoute></PrivetRout>
        },
        {
          path:'/ngo-dashboard',
          element:<PrivetRout><RoleRoute requiredMode="ngo"><Navigate to="/ngo" replace /></RoleRoute></PrivetRout>
        },
        {
          path:'/transit',
          element:<PrivetRout><Transit /></PrivetRout>
        },
        {
          path:'/transit/:donationId',
          element:<PrivetRout><Transit /></PrivetRout>
        },
        {
          path:'/tracking',
          element:<PrivetRout><Transit /></PrivetRout>
        },
        {
          path:'/tracking/:donationId',
          element:<PrivetRout><Transit /></PrivetRout>
        },
        {
          path:'/details/:id',
          element:<PrivetRout><RoleRoute requiredMode="ngo"><Details /></RoleRoute></PrivetRout>
        },
        {
          path: "*",
          element: <RoleDashboardFallback />,
        }
      ]
    },
  ]);