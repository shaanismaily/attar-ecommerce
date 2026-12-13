import { createBrowserRouter } from "react-router-dom";
import Root from "./Root";
import Login from "./components/Login";
import Signup from "./components/Signup";
import { Home, Shop, ProductDetailPage } from "./pages";
import Cart from "./pages/Cart/Cart";
import Checkout from "./pages/Checkout/Checkout";
import { AdminProtected, Protected } from "./components/AuthLayout";
import UserDashboard from "./pages/UserDashboard/UserDashboard";
import About from "./pages/About";
import Contact from "./pages/Contact";
import Products from "./pages/Admin/Products";
import Dashboard from "./pages/Admin/Dashboard";
import Categories from "./pages/Admin/Categories";
import Orders from "./pages/Admin/Orders";
import AdminLayout from "./components/AdminLayout";
import NewSale from "./pages/Admin/Sales/NewSale";
import Sales from "./pages/Admin/Sales/Sales";
import SaleDetails from "./pages/Admin/Sales/SaleDetails";
import Suppliers from "./pages/Admin/Suppliers";
import RawMaterials from "./pages/Admin/RawMaterials";
import Purchases from "./pages/Admin/Purchases/Purchases";
import NewPurchase from "./pages/Admin/Purchases/NewPurchase";
import PurchaseDetails from "./pages/Admin/Purchases/PurchaseDetails";
import Customers from "./pages/Admin/Customers/Customers";
import CustomerDetails from "./pages/Admin/Customers/CustomerDetails";
import Production from "./pages/Admin/Production/Production";
import NewProduction from "./pages/Admin/Production/NewProduction";
import ProductionDetails from "./pages/Admin/Production/ProductionDetails";
import Inventory from "./pages/Admin/Inventory";
import Expenses from "./pages/Admin/Expenses";
import PaymentsAndDues from "./pages/Admin/PaymentsAndDues";
import Reports from "./pages/Admin/Reports";

export const router = createBrowserRouter([
  {
    path: "/",
    Component: Root,
    children: [
      { index: true, Component: Home },
      { path: "shop", Component: Shop },
      { path: "product/:slug", Component: ProductDetailPage },
      { path: "cart", Component: Cart },
      { path: "about", Component: About },
      { path: "contact", Component: Contact },
      {
        path: "checkout",
        element: (
          <Protected authentication={true}>
            <Checkout />
          </Protected>
        ),
      },
      {
        path: "dashboard",
        element: (
          <Protected authentication={true}>
            <UserDashboard />
          </Protected>
        ),
      },
      {
        path: "dashboard/:section",
        element: (
          <Protected authentication={true}>
            <UserDashboard />
          </Protected>
        ),
      },
    ],
  },
  {
    path: "/admin",
    element: (
      <AdminProtected>
        <AdminLayout />
      </AdminProtected>
    ),
    children: [
      { index: true, Component: Dashboard },
      { path: "products", Component: Products },
      { path: "categories", Component: Categories },
      { path: "orders", Component: Orders },
      { path: "sales/new", Component: NewSale },
      { path: "sales", Component: Sales},
      { path: "sales/:id", Component: SaleDetails },
      { path: "suppliers", Component: Suppliers },
      { path: "raw-materials", Component: RawMaterials },
      { path: "purchases", Component: Purchases },
      { path: "purchases/new", Component: NewPurchase },
      { path: "purchases/:id", Component: PurchaseDetails },
      { path: "production", Component: Production },
      { path: "production/new", Component: NewProduction },
      { path: "production/:id", Component: ProductionDetails },
      { path: "inventory", Component: Inventory },
      { path: "expenses", Component: Expenses },
      { path: "payments", Component: PaymentsAndDues },
      { path: "reports", Component: Reports },
      { path: "customers", Component: Customers },
      { path: "customers/:customerId", Component: CustomerDetails },
    ],
  },
  {
    path: "/login",
    Component: Login,
  },
  {
    path: "/register",
    Component: Signup,
  },
]);
