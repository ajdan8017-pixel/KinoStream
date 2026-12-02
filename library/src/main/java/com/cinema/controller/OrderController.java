package com.cinema.controller;

import com.cinema.model.Order;
import com.cinema.model.User;
import com.cinema.service.OrderService;
import com.cinema.service.UserService;
import jakarta.servlet.http.HttpSession;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.math.BigDecimal;
import java.security.Principal;
import java.util.List;
import java.util.Map;

@Controller
public class OrderController {

    private final OrderService orderService;
    private final UserService userService;
    private final CartController cartController;

    public OrderController(OrderService orderService,
                           UserService userService,
                           CartController cartController) {
        this.orderService = orderService;
        this.userService = userService;
        this.cartController = cartController;
    }

    @GetMapping("/checkout")
    public String checkoutPage(HttpSession session,
                               Principal principal,
                               Model model,
                               RedirectAttributes redirectAttributes) {
        Map<Long, Integer> cart = CartController.getCart(session);
        Map<Long, String> cartTypes = CartController.getCartTypes(session);
        List<CartController.CartLine> cartItems = cartController.buildCartLines(cart, cartTypes);

        if (cartItems.isEmpty()) {
            redirectAttributes.addFlashAttribute("errorMessage",
                    "Ваша корзина пуста. Добавьте хотя бы один фильм перед оформлением заказа.");
            return "redirect:/cart";
        }

        BigDecimal totalAmount = cartItems.stream()
                .map(CartController.CartLine::getLineTotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        User currentUser = userService.findByUsername(principal.getName());

        model.addAttribute("cartItems", cartItems);
        model.addAttribute("totalAmount", totalAmount);
        model.addAttribute("currentUser", currentUser);
        return "checkout";
    }

    @PostMapping("/checkout")
    public String processCheckout(@RequestParam String customerName,
                                  @RequestParam String customerEmail,
                                  @RequestParam(defaultValue = "Банковская карта") String paymentMethod,
                                  HttpSession session,
                                  Principal principal,
                                  RedirectAttributes redirectAttributes) {
        if (customerName == null || customerName.isBlank()
                || customerEmail == null || customerEmail.isBlank()) {
            redirectAttributes.addFlashAttribute("errorMessage", "Заполните имя и email получателя.");
            return "redirect:/checkout";
        }

        Map<Long, Integer> cart = CartController.getCart(session);
        Map<Long, String> cartTypes = CartController.getCartTypes(session);

        try {
            Order order = orderService.createOrder(
                    principal.getName(),
                    customerName,
                    customerEmail,
                    paymentMethod,
                    cart,
                    cartTypes
            );
            session.removeAttribute(CartController.CART_SESSION_KEY);
            session.removeAttribute(CartController.CART_TYPES_SESSION_KEY);

            redirectAttributes.addFlashAttribute("successMessage",
                    "Заказ №" + order.getId() + " успешно оформлен! Приятного просмотра.");
            return "redirect:/orders";
        } catch (IllegalStateException | IllegalArgumentException ex) {
            redirectAttributes.addFlashAttribute("errorMessage", ex.getMessage());
            return "redirect:/cart";
        }
    }

    @GetMapping("/orders")
    public String myOrders(Principal principal, Model model) {
        List<Order> orders = orderService.getOrdersForUser(principal.getName());
        model.addAttribute("orders", orders);
        return "orders";
    }
}
