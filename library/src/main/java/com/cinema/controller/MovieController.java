package com.cinema.controller;

import com.cinema.model.Movie;
import com.cinema.service.MovieService;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;

@Controller
@RequestMapping("/movies")
public class MovieController {

    private final MovieService movieService;

    public MovieController(MovieService movieService) {
        this.movieService = movieService;
    }

    @GetMapping
    public String listMovies(@RequestParam(required = false) String query,
                             @RequestParam(required = false) String genre,
                             Model model) {
        model.addAttribute("movies", movieService.searchMovies(query, genre));
        model.addAttribute("genres", movieService.getAllGenres());
        model.addAttribute("searchQuery", query != null ? query : "");
        model.addAttribute("selectedGenre", genre != null ? genre : "");
        return "movies";
    }

    @GetMapping("/{id}")
    public String movieDetail(@PathVariable Long id, Model model) {
        try {
            Movie movie = movieService.findById(id);
            model.addAttribute("movie", movie);
            model.addAttribute("relatedMovies", movieService.getRelatedMovies(movie));
            return "movie-detail";
        } catch (IllegalArgumentException ex) {
            return "redirect:/movies";
        }
    }
}
