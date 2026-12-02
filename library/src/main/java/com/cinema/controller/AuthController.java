package com.cinema.controller;

import com.cinema.model.User;
import com.cinema.service.UserService;
import jakarta.validation.Valid;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
public class AuthController {

    private final UserService userService;

    public AuthController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping("/login")
    public String loginPage() {
        return "login";
    }

    @GetMapping("/register")
    public String registerPage(Model model) {
        if (!model.containsAttribute("user")) {
            model.addAttribute("user", new User());
        }
        return "register";
    }

    @PostMapping("/register")
    public String registerUser(@Valid @ModelAttribute("user") User user,
                               BindingResult bindingResult,
                               @RequestParam(defaultValue = "") String confirmPassword,
                               RedirectAttributes redirectAttributes) {
        if (user.getUsername() != null && userService.existsByUsername(user.getUsername().trim())) {
            bindingResult.rejectValue("username", "error.user", "Этот логин уже занят");
        }
        if (user.getEmail() != null && userService.existsByEmail(user.getEmail().trim())) {
            bindingResult.rejectValue("email", "error.user", "Этот email уже зарегистрирован");
        }
        if (user.getPassword() != null && !user.getPassword().equals(confirmPassword)) {
            bindingResult.rejectValue("password", "error.user", "Пароли не совпадают");
        }

        if (bindingResult.hasErrors()) {
            return "register";
        }

        user.setUsername(user.getUsername().trim());
        user.setEmail(user.getEmail().trim());
        userService.registerUser(user);

        redirectAttributes.addFlashAttribute("successMessage",
                "Регистрация прошла успешно! Войдите под своим логином.");
        return "redirect:/login";
    }
}
