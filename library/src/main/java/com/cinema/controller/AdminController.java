package com.cinema.controller;

import com.cinema.model.Movie;
import com.cinema.service.MovieService;
import com.cinema.service.OrderService;
import jakarta.validation.Valid;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
@RequestMapping("/admin")
public class AdminController {

    private final MovieService movieService;
    private final OrderService orderService;

    public AdminController(MovieService movieService, OrderService orderService) {
        this.movieService = movieService;
        this.orderService = orderService;
    }

    @GetMapping
    public String adminDashboard(@RequestParam(required = false) Long editId, Model model) {
        Movie formMovie;
        boolean isEdit = false;

        if (editId != null) {
            formMovie = movieService.findById(editId);
            isEdit = true;
        } else {
            formMovie = new Movie();
        }

        populateDashboardModel(model, formMovie, isEdit);
        return "admin";
    }

    @PostMapping("/movies/save")
    public String saveMovie(@Valid @ModelAttribute("movie") Movie movie,
                            BindingResult bindingResult,
                            Model model,
                            RedirectAttributes redirectAttributes) {
        boolean isEdit = movie.getId() != null;

        if (bindingResult.hasErrors()) {
            populateDashboardModel(model, movie, isEdit);
            return "admin";
        }

        movieService.save(movie);
        redirectAttributes.addFlashAttribute("successMessage",
                isEdit ? "Фильм «" + movie.getTitle() + "» обновлён."
                        : "Фильм «" + movie.getTitle() + "» добавлен в каталог.");
        return "redirect:/admin";
    }

    @PostMapping("/movies/delete/{id}")
    public String deleteMovie(@PathVariable Long id, RedirectAttributes redirectAttributes) {
        movieService.deleteById(id);
        redirectAttributes.addFlashAttribute("successMessage", "Фильм удалён из каталога.");
        return "redirect:/admin";
    }

    private void populateDashboardModel(Model model, Movie formMovie, boolean isEdit) {
        model.addAttribute("movie", formMovie);
        model.addAttribute("isEdit", isEdit);
        model.addAttribute("movies", movieService.findAll());
        model.addAttribute("orders", orderService.getAllOrders());
    }
}
