package com.cinema.controller;

import com.cinema.model.Movie;
import com.cinema.service.MovieService;
import jakarta.servlet.http.HttpSession;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Controller
@RequestMapping("/cart")
public class CartController {

    public static final String CART_SESSION_KEY = "cart";
    public static final String CART_TYPES_SESSION_KEY = "cartTypes";

    private final MovieService movieService;

    public CartController(MovieService movieService) {
        this.movieService = movieService;
    }

    @GetMapping
    public String viewCart(HttpSession session, Model model) {
        Map<Long, Integer> cart = getCart(session);
        Map<Long, String> cartTypes = getCartTypes(session);

        List<CartLine> cartItems = buildCartLines(cart, cartTypes);
        BigDecimal totalAmount = cartItems.stream()
                .map(CartLine::getLineTotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        int totalCount = cartItems.stream()
                .mapToInt(CartLine::getQuantity)
                .sum();

        model.addAttribute("cartItems", cartItems);
        model.addAttribute("totalAmount", totalAmount);
        model.addAttribute("totalCount", totalCount);
        return "cart";
    }

    @PostMapping("/add/{movieId}")
    public String addToCart(@PathVariable Long movieId,
                            @RequestParam(defaultValue = "RENT") String type,
                            @RequestParam(defaultValue = "/cart") String redirect,
                            HttpSession session,
                            RedirectAttributes redirectAttributes) {
        Movie movie = movieService.findById(movieId);
        Map<Long, Integer> cart = getCart(session);
        Map<Long, String> cartTypes = getCartTypes(session);

        String normalizedType = "BUY".equalsIgnoreCase(type) ? "BUY" : "RENT";
        cart.merge(movieId, 1, Integer::sum);
        cartTypes.put(movieId, normalizedType);

        session.setAttribute(CART_SESSION_KEY, cart);
        session.setAttribute(CART_TYPES_SESSION_KEY, cartTypes);

        String actionLabel = "BUY".equals(normalizedType) ? "Покупка" : "Аренда";
        redirectAttributes.addFlashAttribute("successMessage",
                "Фильм «" + movie.getTitle() + "» (" + actionLabel + ") добавлен в корзину.");

        if (!redirect.startsWith("/")) {
            return "redirect:/cart";
        }
        return "redirect:" + redirect;
    }

    @PostMapping("/update/{movieId}")
    public String updateCartItem(@PathVariable Long movieId,
                                 @RequestParam int quantity,
                                 @RequestParam(required = false) String type,
                                 HttpSession session) {
        Map<Long, Integer> cart = getCart(session);
        Map<Long, String> cartTypes = getCartTypes(session);

        if (quantity <= 0) {
            cart.remove(movieId);
            cartTypes.remove(movieId);
        } else {
            cart.put(movieId, Math.min(quantity, 10));
            if (type != null && !type.isBlank()) {
                cartTypes.put(movieId, "BUY".equalsIgnoreCase(type) ? "BUY" : "RENT");
            }
        }

        session.setAttribute(CART_SESSION_KEY, cart);
        session.setAttribute(CART_TYPES_SESSION_KEY, cartTypes);
        return "redirect:/cart";
    }

    @PostMapping("/remove/{movieId}")
    public String removeFromCart(@PathVariable Long movieId,
                                 HttpSession session,
                                 RedirectAttributes redirectAttributes) {
        Map<Long, Integer> cart = getCart(session);
        Map<Long, String> cartTypes = getCartTypes(session);

        cart.remove(movieId);
        cartTypes.remove(movieId);

        session.setAttribute(CART_SESSION_KEY, cart);
        session.setAttribute(CART_TYPES_SESSION_KEY, cartTypes);
        redirectAttributes.addFlashAttribute("successMessage", "Позиция удалена из корзины.");
        return "redirect:/cart";
    }

    @PostMapping("/clear")
    public String clearCart(HttpSession session, RedirectAttributes redirectAttributes) {
        session.removeAttribute(CART_SESSION_KEY);
        session.removeAttribute(CART_TYPES_SESSION_KEY);
        redirectAttributes.addFlashAttribute("successMessage", "Корзина очищена.");
        return "redirect:/cart";
    }

    public List<CartLine> buildCartLines(Map<Long, Integer> cart, Map<Long, String> cartTypes) {
        List<CartLine> lines = new ArrayList<>();
        for (Map.Entry<Long, Integer> entry : cart.entrySet()) {
            Long movieId = entry.getKey();
            Integer quantity = entry.getValue();
            if (quantity == null || quantity <= 0) {
                continue;
            }
            try {
                Movie movie = movieService.findById(movieId);
                String type = "BUY".equalsIgnoreCase(cartTypes.get(movieId)) ? "BUY" : "RENT";
                BigDecimal unitPrice = "BUY".equals(type) ? movie.getBuyPrice() : movie.getRentPrice();
                lines.add(new CartLine(movie, type, quantity, unitPrice));
            } catch (IllegalArgumentException ignored) {
                // Фильм мог быть удалён администратором
            }
        }
        return lines;
    }

    @SuppressWarnings("unchecked")
    public static Map<Long, Integer> getCart(HttpSession session) {
        Object attr = session.getAttribute(CART_SESSION_KEY);
        if (attr instanceof Map<?, ?>) {
            return (Map<Long, Integer>) attr;
        }
        Map<Long, Integer> cart = new LinkedHashMap<>();
        session.setAttribute(CART_SESSION_KEY, cart);
        return cart;
    }

    @SuppressWarnings("unchecked")
    public static Map<Long, String> getCartTypes(HttpSession session) {
        Object attr = session.getAttribute(CART_TYPES_SESSION_KEY);
        if (attr instanceof Map<?, ?>) {
            return (Map<Long, String>) attr;
        }
        Map<Long, String> types = new LinkedHashMap<>();
        session.setAttribute(CART_TYPES_SESSION_KEY, types);
        return types;
    }

    public static class CartLine {
        private final Movie movie;
        private final String purchaseType;
        private final int quantity;
        private final BigDecimal unitPrice;

        public CartLine(Movie movie, String purchaseType, int quantity, BigDecimal unitPrice) {
            this.movie = movie;
            this.purchaseType = purchaseType;
            this.quantity = quantity;
            this.unitPrice = unitPrice;
        }

        public Movie getMovie() {
            return movie;
        }

        public String getPurchaseType() {
            return purchaseType;
        }

        public String getPurchaseTypeLabel() {
            return "BUY".equalsIgnoreCase(purchaseType) ? "Покупка навсегда" : "Аренда 48 ч.";
        }

        public int getQuantity() {
            return quantity;
        }

        public BigDecimal getUnitPrice() {
            return unitPrice;
        }

        public BigDecimal getLineTotal() {
            return unitPrice.multiply(BigDecimal.valueOf(quantity));
        }
    }
}
