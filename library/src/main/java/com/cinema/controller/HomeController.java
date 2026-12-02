package com.cinema.controller;

import com.cinema.service.MovieService;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class HomeController {

    private final MovieService movieService;

    public HomeController(MovieService movieService) {
        this.movieService = movieService;
    }

    @GetMapping("/")
    public String home(Model model) {
        model.addAttribute("featuredMovie", movieService.getFeaturedMovie());
        model.addAttribute("popularMovies", movieService.getPopularMovies());
        model.addAttribute("newMovies", movieService.getNewReleases());
        model.addAttribute("genres", movieService.getAllGenres());
        return "index";
    }
}
