//! Typed process-start phases without untrusted adapter text or source errors.
//! Runtime port/rootcause typing is a separate boundary from this bootstrap contract.

/// Exact failed bootstrap phase, safe for process stderr and operator diagnostics.
#[derive(Clone, Copy, Eq, PartialEq, thiserror::Error)]
pub enum BootstrapError {
    /// Bootstrap failed during configuration.
    #[error("auth_next_configuration_failed")]
    Configuration,
    /// Bootstrap failed during lifecycle configuration.
    #[error("auth_next_lifecycle_configuration_failed")]
    LifecycleConfiguration,
    /// Bootstrap failed during database connection.
    #[error("auth_next_database_connection_failed")]
    DatabaseConnection,
    /// Bootstrap failed during trusted issuer.
    #[error("auth_next_trusted_issuer_failed")]
    TrustedIssuer,
    /// Bootstrap failed during provider discovery.
    #[error("auth_next_provider_discovery_failed")]
    ProviderDiscovery,
    /// Bootstrap failed during listener bind.
    #[error("auth_next_listener_bind_failed")]
    ListenerBind,
    /// Bootstrap failed during server.
    #[error("auth_next_server_failed")]
    Server,
}

impl std::fmt::Debug for BootstrapError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        std::fmt::Display::fmt(self, f)
    }
}
