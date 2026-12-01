
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  Users,
  UserCheck,
  UserX,
  Eye,
  RefreshCw,
} from "lucide-react";

import {
  getCustomers,
  type Customer,
  type CustomerChannel,
} from "../../../api/customers";

import Pagination from "../../../components/Pagination";

type ChannelFilter = "ALL" | "ONLINE" | "OFFLINE" | "BOTH";
type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

function Customers() {
  const navigate = useNavigate();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCustomers, setTotalCustomers] = useState(0);

  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [channel, setChannel] = useState<ChannelFilter>("ALL");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const fetchCustomers = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await getCustomers({
          page,
          limit: 20,
          ...(appliedSearch && { search: appliedSearch }),
          ...(channel !== "ALL" && { channel }),
          ...(status !== "ALL" && {
            isActive: status === "ACTIVE",
          }),
          sort,
        });

        if (cancelled) return;

        const result = response.data.data;

        setCustomers(result.customers);
        setTotalPages(result.pagination.totalPages);
        setTotalCustomers(result.pagination.totalCustomers);
      } catch (err) {
        if (cancelled) return;

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load customers. Please try again."
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void fetchCustomers();

    return () => {
      cancelled = true;
    };
  }, [page, appliedSearch, channel, status, sort]);

  const activeCount = customers.filter(
    (customer) => customer.isActive
  ).length;

  const inactiveCount = customers.length - activeCount;

  const onlineCount = customers.filter(
    (customer) => customer.channels.includes("ONLINE")
  ).length;

  const offlineCount = customers.filter(
    (customer) => customer.channels.includes("OFFLINE")
  ).length;

  const applySearch = () => {
    setPage(1);
    setAppliedSearch(search.trim());
  };

  const clearSearch = () => {
    setSearch("");
    setAppliedSearch("");
    setPage(1);
  };

  const getChannelLabel = (channels: CustomerChannel[]) => {
    if (channels.includes("ONLINE") && channels.includes("OFFLINE")) {
      return "ONLINE + OFFLINE";
    }

    if (channels.includes("ONLINE")) return "ONLINE";
    if (channels.includes("OFFLINE")) return "OFFLINE";

    return "UNSPECIFIED";
  };

  const formatDate = (date: string) =>
    new Date(date).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#0b3522]">
            Customers
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage your online and offline customer relationships.
          </p>
        </div>

        <button
          onClick={() => {
            setPage(1);
            setAppliedSearch(search.trim());
          }}
          className="flex items-center justify-center gap-2 rounded-lg border border-[#e5e1d7] px-4 py-3 text-sm font-medium text-[#0F5132] transition hover:bg-[#f7f6f2]"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-lg bg-[#f7f6f2] text-[#0F5132]">
              <Users size={21} />
            </div>
            <div>
              <p className="text-sm text-gray-500">
                Matching customers
              </p>
              <p className="text-2xl font-semibold text-[#0b3522]">
                {totalCustomers}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-lg bg-green-50 text-green-700">
              <UserCheck size={21} />
            </div>
            <div>
              <p className="text-sm text-gray-500">
                Active on this page
              </p>
              <p className="text-2xl font-semibold text-[#0F5132]">
                {activeCount}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-lg bg-gray-100 text-gray-500">
              <UserX size={21} />
            </div>
            <div>
              <p className="text-sm text-gray-500">
                Inactive on this page
              </p>
              <p className="text-2xl font-semibold text-gray-600">
                {inactiveCount}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Search and filters */}
      <section className="rounded-xl border border-[#e5e1d7] bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
          <div className="flex-1">
            <label className="mb-2 block text-sm font-medium text-gray-600">
              Search customers
            </label>

            <div className="relative">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />

              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") applySearch();
                }}
                placeholder="Search by name, phone or email..."
                className="w-full rounded-lg border border-[#e5e1d7] py-3 pl-10 pr-4 text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
          </div>

          <button
            onClick={applySearch}
            className="flex items-center justify-center gap-2 rounded-lg bg-[#0F5132] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#0b3522]"
          >
            <Search size={16} />
            Search
          </button>

          <button
            onClick={clearSearch}
            className="rounded-lg border border-[#e5e1d7] px-5 py-3 text-sm text-gray-600 transition hover:border-[#0F5132] hover:text-[#0F5132]"
          >
            Clear
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-2 block text-sm text-gray-600">
              Customer channel
            </label>
            <select
              value={channel}
              onChange={(event) => {
                setChannel(event.target.value as ChannelFilter);
                setPage(1);
              }}
              className="w-full rounded-lg border border-[#e5e1d7] bg-white px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
            >
              <option value="ALL">All channels</option>
              <option value="ONLINE">Online</option>
              <option value="OFFLINE">Offline</option>
              <option value="BOTH">Online + Offline</option>
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm text-gray-600">
              Customer status
            </label>
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as StatusFilter);
                setPage(1);
              }}
              className="w-full rounded-lg border border-[#e5e1d7] bg-white px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm text-gray-600">
              Sort by
            </label>
            <select
              value={sort}
              onChange={(event) => {
                setSort(event.target.value as "newest" | "oldest");
                setPage(1);
              }}
              className="w-full rounded-lg border border-[#e5e1d7] bg-white px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-4 text-xs text-gray-500">
          <span>Online on this page: {onlineCount}</span>
          <span>Offline on this page: {offlineCount}</span>
        </div>
      </section>

      {/* Customer directory */}
      <section className="overflow-hidden rounded-xl border border-[#e5e1d7] bg-white">
        <div className="flex flex-col gap-1 border-b border-[#e5e1d7] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-display text-lg font-semibold text-[#0b3522]">
            Customer directory
          </h2>

          <span className="text-xs text-gray-500">
            {totalCustomers} matching customers
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-sm text-gray-500">
            Loading customers...
          </div>
        ) : customers.length === 0 ? (
          <div className="p-12 text-center">
            <Users
              size={36}
              className="mx-auto mb-3 text-gray-300"
            />
            <p className="font-medium text-[#0b3522]">
              No customers found
            </p>
            <p className="mt-1 text-sm text-gray-500">
              Customers linked through POS sales and online registrations will appear here.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-212.5 text-left text-sm">
                <thead className="bg-[#f7f6f2] text-xs uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-5 py-4 font-medium">Customer</th>
                    <th className="px-5 py-4 font-medium">Contact</th>
                    <th className="px-5 py-4 font-medium">Channel</th>
                    <th className="px-5 py-4 font-medium">Joined</th>
                    <th className="px-5 py-4 font-medium">Status</th>
                    <th className="px-5 py-4 text-right font-medium">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#e5e1d7]">
                  {customers.map((customer) => (
                    <tr
                      key={customer._id}
                      className="transition hover:bg-[#fdfcf9]"
                    >
                      <td className="px-5 py-4">
                        <p className="font-medium text-[#0b3522]">
                          {customer.fullName}
                        </p>
                        <p className="mt-0.5 text-xs text-gray-400">
                          {customer.user ? "Registered account" : "Guest customer"}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="text-gray-700">
                          {customer.phone || "No phone"}
                        </p>
                        <p className="mt-0.5 text-xs text-gray-400">
                          {customer.email || "No email"}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-md bg-[#f7f6f2] px-2.5 py-1 text-xs font-medium text-[#0b3522]">
                          {getChannelLabel(customer.channels)}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-gray-600">
                        {formatDate(customer.createdAt)}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-[10px] font-medium ${
                            customer.isActive
                              ? "bg-green-50 text-green-700"
                              : "bg-gray-100 text-gray-500"
                          }`}
                        >
                          {customer.isActive ? "ACTIVE" : "INACTIVE"}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <button
                          onClick={() =>
                            navigate(`/admin/customers/${customer._id}`)
                          }
                          title="View customer profile"
                          aria-label={`View ${customer.fullName}`}
                          className="rounded-lg border border-[#e5e1d7] p-2 text-gray-500 transition hover:border-[#0F5132] hover:text-[#0F5132]"
                        >
                          <Eye size={17} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="border-t border-[#e5e1d7] px-4 py-4">
                <Pagination
                  page={page}
                  totalPages={totalPages}
                  setPage={setPage}
                />
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

export default Customers;
