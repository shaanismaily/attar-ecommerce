
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
} from "lucide-react";

import {
  createSale,
  type CreateSalePayload,
  type PaymentMethod,
} from "../../../api/sales";
import useProducts from "../../../hooks/useProducts";
import {
  calculateAmountReceived,
  calculateCartTotalPaise,
  calculateCashChange,
  calculateLineTotalPaise,
  fromPaise,
  isValidMoneyAmount,
  parseAmount,
  toPaise,
} from "./paymentCalculations";

type CartItem = {
  variantId: string;
  productName: string;
  volume: number;
  listedPrice: number;
  sellingPrice: number;
  quantity: number;
  stock: number;
};

function NewSale() {
  const navigate = useNavigate();

  const {
    products,
    loading: productsLoading,
    error: productsError,
  } = useProducts({ limit: 50 });

  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [notes, setNotes] = useState("");

  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("CASH");
  const [amountReceived, setAmountReceived] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [completedSale, setCompletedSale] = useState<{
    receiptNumber: string;
    totalAmount: number;
    changeReturned: number;
  } | null>(null);

  const availableProducts = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return products
      .filter((product) => product.isPublished)
      .map((product) => ({
        ...product,
        variants: product.variants.filter(
          (variant) =>
            variant.isAvailable && variant.stock > 0
        ),
      }))
      .filter((product) => product.variants.length > 0)
      .filter((product) => {
        if (!normalizedSearch) return true;

        return product.name
          .toLowerCase()
          .includes(normalizedSearch);
      });
  }, [products, search]);

  const totalPaise = useMemo(
    () => calculateCartTotalPaise(cart),
    [cart]
  );
  const totalAmount = fromPaise(totalPaise);
  const cashAmountReceived = parseAmount(amountReceived);
  const hasValidCashAmount = isValidMoneyAmount(cashAmountReceived);
  const receivedAmount = calculateAmountReceived(
    paymentMethod,
    totalPaise,
    cashAmountReceived
  );
  const changeReturned =
    paymentMethod === "CASH" && hasValidCashAmount
      ? calculateCashChange(totalPaise, cashAmountReceived)
      : 0;

  const addToCart = (
    productName: string,
    variant: {
      _id: string;
      volume: number;
      price: number;
      stock: number;
    }
  ) => {
    setError("");

    setCart((previousCart) => {
      const existingItem = previousCart.find(
        (item) => item.variantId === variant._id
      );

      if (existingItem) {
        if (existingItem.quantity >= variant.stock) {
          setError(
            `Only ${variant.stock} units of ${productName} (${variant.volume} ml) are available.`
          );
          return previousCart;
        }

        return previousCart.map((item) =>
          item.variantId === variant._id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [
        ...previousCart,
        {
          variantId: variant._id,
          productName,
          volume: variant.volume,
          listedPrice: variant.price,
          sellingPrice: variant.price,
          quantity: 1,
          stock: variant.stock,
        },
      ];
    });
  };

  const updateQuantity = (
    variantId: string,
    quantity: number
  ) => {
    setCart((previousCart) =>
      previousCart.map((item) =>
        item.variantId === variantId
          ? {
              ...item,
              quantity: Math.min(
                item.stock,
                Math.max(1, quantity)
              ),
            }
          : item
      )
    );
  };

  const updateSellingPrice = (
    variantId: string,
    price: number
  ) => {
    setCart((previousCart) =>
      previousCart.map((item) =>
        item.variantId === variantId
          ? { ...item, sellingPrice: price }
          : item
      )
    );
  };

  const removeFromCart = (variantId: string) => {
    setCart((previousCart) =>
      previousCart.filter(
        (item) => item.variantId !== variantId
      )
    );
  };

  const handlePaymentMethodChange = (
    method: PaymentMethod
  ) => {
    setPaymentMethod(method);
  };

  const handleSubmit = async () => {
    setError("");

    if (cart.length === 0) {
      setError("Please add at least one product.");
      return;
    }

    const invalidItem = cart.find(
      (item) =>
        !isValidMoneyAmount(item.sellingPrice) ||
        item.sellingPrice <= 0 ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1
    );

    if (invalidItem) {
      setError(
        `Please check the price and quantity for ${invalidItem.productName}.`
      );
      return;
    }

    if (paymentMethod === "CASH") {
      if (
        !hasValidCashAmount ||
        toPaise(cashAmountReceived) < totalPaise
      ) {
        setError(
          "Amount received must be equal to or greater than the total."
        );
        return;
      }
    }

    if (
      paymentMethod !== "CASH" &&
      receivedAmount !== totalAmount
    ) {
      setError(
        "For UPI and Card payments, the received amount must equal the total."
      );
      return;
    }

    const payload: CreateSalePayload = {
      items: cart.map((item) => ({
        variantId: item.variantId,
        quantity: item.quantity,
        sellingPrice: item.sellingPrice,
      })),
      paymentMethod,
      amountReceived: receivedAmount,
      ...(customerName.trim() && {
        customerName: customerName.trim(),
      }),
      ...(customerPhone.trim() && {
        customerPhone: customerPhone.trim(),
      }),
      ...(notes.trim() && {
        notes: notes.trim(),
      }),
    };

    try {
      setSubmitting(true);

      const response = await createSale(payload);
      const sale = response.data.data;

      setCompletedSale({
        receiptNumber: sale.receiptNumber,
        totalAmount: sale.totalAmount,
        changeReturned: sale.changeReturned,
      });

      setCart([]);
      setCustomerName("");
      setCustomerPhone("");
      setNotes("");
      setAmountReceived("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to complete the sale. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (completedSale) {
    return (
      <div className="mx-auto max-w-xl py-12">
        <div className="rounded-2xl border border-[#e5e1d7] bg-white p-8 text-center shadow-sm">
          <CheckCircle2
            size={56}
            className="mx-auto mb-4 text-[#0F5132]"
          />

          <h1 className="font-display text-2xl font-semibold text-[#0b3522]">
            Sale completed!
          </h1>

          <p className="mt-2 text-sm text-gray-500">
            The transaction has been recorded successfully.
          </p>

          <div className="my-8 rounded-xl bg-[#f7f6f2] p-5">
            <p className="text-xs uppercase tracking-wider text-gray-500">
              Receipt number
            </p>
            <p className="mt-1 font-semibold text-[#0b3522]">
              {completedSale.receiptNumber}
            </p>

            <p className="mt-5 text-xs uppercase tracking-wider text-gray-500">
              Total paid
            </p>
            <p className="mt-1 text-3xl font-semibold text-[#0b3522]">
              ₹{completedSale.totalAmount.toFixed(2)}
            </p>

            {completedSale.changeReturned > 0 && (
              <p className="mt-3 text-sm text-gray-600">
                Change returned: ₹
                {completedSale.changeReturned.toFixed(2)}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              onClick={() => navigate("/admin/sales")}
              className="flex-1 rounded-lg border border-[#0F5132] px-5 py-3 font-medium text-[#0F5132] transition hover:bg-[#f7f6f2]"
            >
              View sales
            </button>

            <button
              onClick={() => setCompletedSale(null)}
              className="flex-1 rounded-lg bg-[#0F5132] px-5 py-3 font-medium text-white transition hover:bg-[#0b3522]"
            >
              New sale
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <button
            onClick={() => navigate("/admin/sales")}
            className="mb-3 flex items-center gap-2 text-sm text-gray-500 transition hover:text-[#0F5132]"
          >
            <ArrowLeft size={16} />
            Back to sales
          </button>

          <h1 className="font-display text-2xl font-semibold text-[#0b3522]">
            New Sale
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Create a new transaction at the SHAAN counter.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg bg-[#f7f6f2] px-4 py-3 text-sm text-[#0b3522]">
          <ShoppingBag size={18} />
          {cart.length} {cart.length === 1 ? "item" : "items"} in cart
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.4fr_1fr]">
        {/* Product selection */}
        <section className="space-y-4">
          <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
            <h2 className="font-display text-lg font-semibold text-[#0b3522]">
              Select products
            </h2>

            <div className="relative mt-4">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                type="text"
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                placeholder="Search attar by name..."
                className="w-full rounded-lg border border-[#e5e1d7] bg-[#fdfcf9] py-3 pl-10 pr-4 text-sm outline-none transition focus:border-[#0F5132]"
              />
            </div>
          </div>

          {productsLoading ? (
            <div className="rounded-xl border border-[#e5e1d7] bg-white p-8 text-center text-sm text-gray-500">
              Loading products...
            </div>
          ) : productsError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
              Unable to load products. Please refresh and try again.
            </div>
          ) : availableProducts.length === 0 ? (
            <div className="rounded-xl border border-[#e5e1d7] bg-white p-8 text-center">
              <ShoppingBag
                size={32}
                className="mx-auto mb-3 text-gray-300"
              />
              <p className="font-medium text-[#0b3522]">
                No available products found
              </p>
              <p className="mt-1 text-sm text-gray-500">
                Try another search or check product availability and stock.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {availableProducts.map((product) => (
                <div
                  key={product._id}
                  className="rounded-xl border border-[#e5e1d7] bg-white p-4"
                >
                  <h3 className="font-medium text-[#0b3522]">
                    {product.name}
                  </h3>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {product.variants.map((variant) => (
                      <button
                        key={variant._id}
                        onClick={() =>
                          addToCart(product.name, variant)
                        }
                        className="rounded-lg border border-[#e5e1d7] px-3 py-2 text-left transition hover:border-[#0F5132] hover:bg-[#f7f6f2]"
                      >
                        <span className="block text-sm font-medium text-[#0b3522]">
                          {variant.volume} ml
                        </span>
                        <span className="block text-xs text-gray-500">
                          ₹{variant.price} · Stock: {variant.stock}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Cart and checkout */}
        <section className="space-y-4">
          <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
            <h2 className="font-display text-lg font-semibold text-[#0b3522]">
              Current order
            </h2>

            {cart.length === 0 ? (
              <div className="py-10 text-center">
                <ShoppingBag
                  size={32}
                  className="mx-auto mb-3 text-gray-300"
                />
                <p className="text-sm text-gray-500">
                  Your cart is empty.
                </p>
                <p className="mt-1 text-xs text-gray-400">
                  Select a product to get started.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {cart.map((item) => (
                  <div
                    key={item.variantId}
                    className="border-b border-[#e5e1d7] pb-4 last:border-0"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-[#0b3522]">
                          {item.productName}
                        </p>
                        <p className="text-xs text-gray-500">
                          {item.volume} ml · Listed price: ₹
                          {item.listedPrice}
                        </p>
                      </div>

                      <button
                        onClick={() =>
                          removeFromCart(item.variantId)
                        }
                        className="rounded-md p-2 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                        aria-label={`Remove ${item.productName}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs text-gray-500">
                          Selling price (₹)
                        </label>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={item.sellingPrice}
                          onChange={(event) =>
                            updateSellingPrice(
                              item.variantId,
                              Number(event.target.value)
                            )
                          }
                          className="w-full rounded-lg border border-[#e5e1d7] px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs text-gray-500">
                          Quantity
                        </label>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() =>
                              updateQuantity(
                                item.variantId,
                                item.quantity - 1
                              )
                            }
                            disabled={item.quantity <= 1}
                            className="rounded-md border border-[#e5e1d7] p-2 disabled:opacity-40"
                          >
                            <Minus size={14} />
                          </button>

                          <span className="min-w-6 text-center text-sm font-medium">
                            {item.quantity}
                          </span>

                          <button
                            onClick={() =>
                              updateQuantity(
                                item.variantId,
                                item.quantity + 1
                              )
                            }
                            disabled={item.quantity >= item.stock}
                            className="rounded-md border border-[#e5e1d7] p-2 disabled:opacity-40"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      </div>
                    </div>

                    <p className="mt-2 text-right text-sm font-medium text-[#0b3522]">
                      ₹
                      {fromPaise(
                        calculateLineTotalPaise(item)
                      ).toFixed(2)}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 flex items-center justify-between border-t border-[#e5e1d7] pt-4">
              <span className="font-medium text-gray-600">
                Total amount
              </span>
              <span className="text-xl font-semibold text-[#0b3522]">
                ₹{totalAmount.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
            <h2 className="font-display text-lg font-semibold text-[#0b3522]">
              Customer details
            </h2>

            <div className="mt-4 space-y-3">
              <input
                type="text"
                value={customerName}
                onChange={(event) =>
                  setCustomerName(event.target.value)
                }
                placeholder="Customer name (optional)"
                className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
              />

              <input
                type="tel"
                value={customerPhone}
                onChange={(event) =>
                  setCustomerPhone(event.target.value)
                }
                placeholder="Phone number (optional)"
                className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
              />

              <textarea
                value={notes}
                onChange={(event) =>
                  setNotes(event.target.value)
                }
                placeholder="Sale notes (optional)"
                rows={2}
                className="w-full resize-none rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
          </div>

          <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
            <h2 className="font-display text-lg font-semibold text-[#0b3522]">
              Payment
            </h2>

            <div className="mt-4 grid grid-cols-3 gap-2">
              {(["CASH", "UPI", "CARD"] as PaymentMethod[]).map(
                (method) => (
                  <button
                    key={method}
                    onClick={() =>
                      handlePaymentMethodChange(method)
                    }
                    className={`rounded-lg border px-3 py-3 text-sm font-medium transition ${
                      paymentMethod === method
                        ? "border-[#0F5132] bg-[#0F5132] text-white"
                        : "border-[#e5e1d7] text-gray-600 hover:border-[#0F5132]"
                    }`}
                  >
                    {method}
                  </button>
                )
              )}
            </div>

            <div className="mt-4">
              <label className="mb-2 block text-sm text-gray-600">
                Amount received (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={
                  paymentMethod === "CASH"
                    ? amountReceived
                    : totalAmount.toFixed(2)
                }
                onChange={(event) =>
                  setAmountReceived(event.target.value)
                }
                disabled={paymentMethod !== "CASH"}
                placeholder={totalAmount.toFixed(2)}
                className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132] disabled:bg-gray-50 disabled:text-gray-500"
              />
            </div>

            {paymentMethod === "CASH" && (
              <div className="mt-4 flex items-center justify-between rounded-lg bg-[#f7f6f2] px-4 py-3">
                <span className="text-sm text-gray-600">
                  Change to return
                </span>
                <span className="font-semibold text-[#0b3522]">
                  ₹{changeReturned.toFixed(2)}
                </span>
              </div>
            )}

            <button
              onClick={handleSubmit}
              disabled={
                submitting ||
                cart.length === 0 ||
                productsLoading
              }
              className="mt-5 w-full rounded-lg bg-[#0F5132] px-5 py-3 font-medium text-white transition hover:bg-[#0b3522] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "Processing sale..." : "Complete sale"}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

export default NewSale;
