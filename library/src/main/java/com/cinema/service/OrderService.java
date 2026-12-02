package com.cinema.service;

import com.cinema.model.Movie;
import com.cinema.model.Order;
import com.cinema.model.OrderItem;
import com.cinema.model.User;
import com.cinema.repository.MovieRepository;
import com.cinema.repository.OrderRepository;
import com.cinema.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Service
public class OrderService {

    private final OrderRepository orderRepository;
    private final UserRepository userRepository;
    private final MovieRepository movieRepository;

    public OrderService(OrderRepository orderRepository,
                        UserRepository userRepository,
                        MovieRepository movieRepository) {
        this.orderRepository = orderRepository;
        this.userRepository = userRepository;
        this.movieRepository = movieRepository;
    }

    @Transactional
    public Order createOrder(String username,
                             String customerName,
                             String customerEmail,
                             String paymentMethod,
                             Map<Long, Integer> cart,
                             Map<Long, String> cartTypes) {
        if (cart == null || cart.isEmpty()) {
            throw new IllegalStateException("Корзина пуста");
        }

        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalArgumentException("Пользователь не найден: " + username));

        Order order = new Order();
        order.setUser(user);
        order.setCustomerName(customerName.trim());
        order.setCustomerEmail(customerEmail.trim());
        order.setPaymentMethod(paymentMethod);
        order.setStatus("ОПЛАЧЕН");
        order.setCreatedAt(LocalDateTime.now());

        BigDecimal total = BigDecimal.ZERO;

        for (Map.Entry<Long, Integer> entry : cart.entrySet()) {
            Long movieId = entry.getKey();
            int quantity = entry.getValue() != null ? entry.getValue() : 1;
            if (quantity <= 0) {
                continue;
            }

            Movie movie = movieRepository.findById(movieId)
                    .orElseThrow(() -> new IllegalArgumentException("Фильм не найден: " + movieId));

            String type = (cartTypes != null && "BUY".equalsIgnoreCase(cartTypes.get(movieId)))
                    ? "BUY"
                    : "RENT";

            BigDecimal unitPrice = "BUY".equals(type) ? movie.getBuyPrice() : movie.getRentPrice();

            OrderItem item = new OrderItem();
            item.setOrder(order);
            item.setMovieId(movie.getId());
            item.setMovieTitle(movie.getTitle());
            item.setPosterUrl(movie.getPosterUrl());
            item.setPurchaseType(type);
            item.setQuantity(quantity);
            item.setUnitPrice(unitPrice);

            order.getItems().add(item);
            total = total.add(unitPrice.multiply(BigDecimal.valueOf(quantity)));
        }

        if (order.getItems().isEmpty()) {
            throw new IllegalStateException("В корзине нет доступных фильмов для оформления");
        }

        order.setTotalAmount(total);
        return orderRepository.save(order);
    }

    @Transactional(readOnly = true)
    public List<Order> getOrdersForUser(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalArgumentException("Пользователь не найден: " + username));
        return orderRepository.findByUserOrderByCreatedAtDesc(user);
    }

    @Transactional(readOnly = true)
    public List<Order> getAllOrders() {
        return orderRepository.findAllByOrderByCreatedAtDesc();
    }
}
